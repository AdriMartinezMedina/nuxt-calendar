import { beforeAll, describe, expect, it } from 'vitest'
import type { Db } from '../../server/db'
import { createCalendar } from '../../server/services/calendars'
import { createEvent, setAttendance } from '../../server/services/events'
import { getFreeSlots } from '../../server/services/free-slots'
import { acceptInvitation, createInvitation } from '../../server/services/invitations'
import { setAvailability } from '../../server/services/availability'
import { createTemplate, setAssignments } from '../../server/services/shifts'
import { buildAvailabilitySchema } from '../../shared/schemas/availability'
import { buildEventSchema } from '../../shared/schemas/event'
import { buildShiftTemplateSchema } from '../../shared/schemas/shift'
import { createTestDb, createUser } from './helpers/db'

let db: Db
beforeAll(async () => {
  db = await createTestDb()
})

const NOW = new Date('2030-01-01T00:00:00Z')
const DAY = '2030-06-10'
const base = { from: DAY, to: DAY, duration: '60', tz: 'Europe/Madrid' }

async function setup() {
  const owner = await createUser(db, 'Owner')
  const calendar = await createCalendar(db, owner.id, { name: 'Huecos' })
  const join = async (role: 'editor' | 'viewer') => {
    const user = await createUser(db, role)
    const invitation = await createInvitation(db, owner.id, calendar.id, { role })
    await acceptInvitation(db, user, invitation.token)
    return user
  }
  return { owner, calendar, editor: await join('editor'), viewer: await join('viewer') }
}

const slots = (userId: string, calendarId: string, query: Record<string, unknown> = {}) =>
  getFreeSlots(db, userId, calendarId, { ...base, ...query }, NOW)

const code = (promise: Promise<unknown>) =>
  promise.then(
    () => null,
    (e: { statusCode: number; data: { code: string } }) => ({
      status: e.statusCode,
      code: e.data.code,
    }),
  )

const event = (title: string, start: string, end: string, extra: Record<string, unknown> = {}) =>
  buildEventSchema().parse({
    title,
    start,
    end,
    timezone: 'Europe/Madrid',
    allDay: false,
    ...extra,
  })

const hours = (result: Awaited<ReturnType<typeof slots>>) =>
  result.slots.map((s) => [s.startsAt, s.endsAt])
const at = (time: string) => new Date(`${DAY}T${time}:00+02:00`).toISOString()

describe('permisos', () => {
  it('cualquier miembro, incluso lector, puede consultar', async () => {
    const { viewer, calendar } = await setup()
    const result = await slots(viewer.id, calendar.id)
    expect(result.slots).toHaveLength(1)
    expect(result.timezone).toBe('Europe/Madrid')
    expect(result.memberIds).toHaveLength(3)
  })

  it('un no miembro recibe 404 y un id inválido también', async () => {
    const { calendar } = await setup()
    const stranger = await createUser(db, 'Stranger')
    expect(await code(slots(stranger.id, calendar.id))).toEqual({
      status: 404,
      code: 'calendar_not_found',
    })
    expect(await code(slots(stranger.id, 'no-es-uuid'))).toEqual({
      status: 404,
      code: 'calendar_not_found',
    })
  })

  it('pedir un miembro de otro calendario es 404', async () => {
    const { owner, calendar } = await setup()
    const other = await createUser(db, 'Other')
    const result = await code(slots(owner.id, calendar.id, { members: other.id }))
    expect(result).toEqual({ status: 404, code: 'member_not_found' })
  })
})

describe('validación', () => {
  it.each([
    ['sin duración', { duration: undefined }],
    ['duración menor de 30 min', { duration: '29' }],
    ['duración mayor de 12 h', { duration: '721' }],
    ['duración no numérica', { duration: 'abc' }],
    ['fecha inválida', { from: '2030-02-30' }],
    ['rango invertido', { from: '2030-06-12', to: '2030-06-10' }],
    ['rango de 32 días', { from: '2030-06-01', to: '2030-07-02' }],
    ['ventana invertida', { windowStart: '20:00', windowEnd: '10:00' }],
    ['ventana mal formada', { windowStart: '8am' }],
    ['zona horaria desconocida', { tz: 'Mars/Base' }],
    ['miembro no uuid', { members: 'abc' }],
    ['límite fuera de rango', { limit: '51' }],
  ])('rechaza %s con 422', async (_name, override) => {
    const { owner, calendar } = await setup()
    expect(await code(slots(owner.id, calendar.id, override))).toEqual({
      status: 422,
      code: 'invalid_free_slots',
    })
  })

  it('acepta 31 días y aplica los valores por defecto', async () => {
    const { owner, calendar } = await setup()
    const result = await slots(owner.id, calendar.id, {
      from: '2030-06-01',
      to: '2030-07-01',
      windowStart: undefined,
      windowEnd: undefined,
      limit: undefined,
    })
    expect(result.slots).toHaveLength(10)
  })

  it('usa la zona horaria del usuario si no se indica tz', async () => {
    const { owner, calendar } = await setup()
    const result = await slots(owner.id, calendar.id, { tz: undefined })
    expect(result.timezone).toBe('Europe/Madrid')
  })
})

describe('eventos', () => {
  it('los eventos de un miembro ocupan solo a ese miembro', async () => {
    const { owner, editor, calendar } = await setup()
    await createEvent(db, owner.id, calendar.id, event('Reunión', `${DAY}T08:00`, `${DAY}T20:00`))
    const all = await slots(owner.id, calendar.id)
    expect(hours(all)).toEqual([[at('20:00'), at('22:00')]])
    const onlyEditor = await slots(owner.id, calendar.id, { members: editor.id })
    expect(hours(onlyEditor)).toEqual([[at('08:00'), at('22:00')]])
  })

  it('un asistente ocupa su hueco salvo que haya rechazado', async () => {
    const { owner, editor, calendar } = await setup()
    const created = await createEvent(
      db,
      owner.id,
      calendar.id,
      event('Cena', `${DAY}T08:00`, `${DAY}T22:00`),
    )
    await setAttendance(db, editor.id, calendar.id, created.id, 'maybe')
    expect(await slots(owner.id, calendar.id, { members: editor.id })).toMatchObject({ slots: [] })
    await setAttendance(db, editor.id, calendar.id, created.id, 'not_going')
    expect((await slots(owner.id, calendar.id, { members: editor.id })).slots).toHaveLength(1)
    await setAttendance(db, owner.id, calendar.id, created.id, 'not_going')
    expect((await slots(owner.id, calendar.id)).slots).toHaveLength(1)
  })

  it('los eventos privados ajenos cuentan como ocupación sin revelar su contenido', async () => {
    const { owner, editor, calendar } = await setup()
    await createEvent(
      db,
      owner.id,
      calendar.id,
      event('Dentista secreto', `${DAY}T10:00`, `${DAY}T22:00`, {
        private: true,
        description: 'Revisión confidencial',
        location: 'Clínica Norte',
      }),
    )
    const result = await slots(editor.id, calendar.id)
    expect(hours(result)).toEqual([[at('08:00'), at('10:00')]])
    const json = JSON.stringify(result)
    for (const leaked of ['Dentista', 'confidencial', 'Clínica', owner.name]) {
      expect(json).not.toContain(leaked)
    }
    expect(Object.keys(result.slots[0]!).sort()).toEqual([
      'endsAt',
      'score',
      'startsAt',
      'suggestedEnd',
      'suggestedStart',
    ])
  })

  it('las ocurrencias de una serie también ocupan', async () => {
    const { owner, calendar } = await setup()
    await createEvent(
      db,
      owner.id,
      calendar.id,
      event('Gimnasio', '2030-06-03T08:00', '2030-06-03T22:00', {
        recurrence: { freq: 'daily', interval: 1, count: 30 },
      }),
    )
    expect((await slots(owner.id, calendar.id)).slots).toEqual([])
  })
})

describe('turnos y disponibilidad', () => {
  const template = (overrides: Record<string, unknown>) =>
    buildShiftTemplateSchema().parse({ name: 'Turno', code: 'X', color: '#f59e0b', ...overrides })

  it('el turno de noche bloquea la madrugada siguiente', async () => {
    const { owner, calendar } = await setup()
    const night = await createTemplate(
      db,
      owner.id,
      calendar.id,
      template({ name: 'Noche', code: 'N', startTime: '22:00', endTime: '06:00' }),
    )
    await setAssignments(db, owner.id, calendar.id, {
      userId: owner.id,
      assignments: [{ date: '2030-06-09', templateId: night.id }],
    })
    const result = await slots(owner.id, calendar.id, { windowStart: '00:00', windowEnd: '12:00' })
    expect(hours(result)).toEqual([[at('06:00'), at('12:00')]])
  })

  it('"Libre" (blocksTime=false) no bloquea y "Vacaciones" sí', async () => {
    const { owner, calendar } = await setup()
    const off = await createTemplate(
      db,
      owner.id,
      calendar.id,
      template({ code: 'L', blocksTime: false }),
    )
    const vacation = await createTemplate(db, owner.id, calendar.id, template({ code: 'V' }))
    expect(off.blocksTime).toBe(false)
    expect(vacation.blocksTime).toBe(true)

    await setAssignments(db, owner.id, calendar.id, {
      userId: owner.id,
      assignments: [{ date: DAY, templateId: off.id }],
    })
    expect((await slots(owner.id, calendar.id)).slots).toHaveLength(1)
    await setAssignments(db, owner.id, calendar.id, {
      userId: owner.id,
      assignments: [{ date: DAY, templateId: vacation.id }],
    })
    expect((await slots(owner.id, calendar.id)).slots).toEqual([])
  })

  it('busy bloquea y available no anula un evento', async () => {
    const { owner, editor, calendar } = await setup()
    const block = (status: string, start: string, end: string) =>
      buildAvailabilitySchema().parse({
        status,
        startsAt: new Date(`${DAY}T${start}:00+02:00`).toISOString(),
        endsAt: new Date(`${DAY}T${end}:00+02:00`).toISOString(),
      })
    await setAvailability(db, editor.id, calendar.id, block('busy', '08:00', '12:00'), NOW)
    expect(hours(await slots(owner.id, calendar.id))).toEqual([[at('12:00'), at('22:00')]])

    await createEvent(db, editor.id, calendar.id, event('Plan', `${DAY}T12:00`, `${DAY}T22:00`))
    await setAvailability(db, editor.id, calendar.id, block('available', '08:00', '22:00'), NOW)
    expect((await slots(owner.id, calendar.id, { members: editor.id })).slots).toHaveLength(1)
    expect(hours(await slots(owner.id, calendar.id, { members: editor.id }))).toEqual([
      [at('08:00'), at('12:00')],
    ])
  })
})

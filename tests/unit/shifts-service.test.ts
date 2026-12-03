import { beforeAll, describe, expect, it } from 'vitest'
import { and, eq } from 'drizzle-orm'
import type { Db } from '../../server/db'
import { calendarMembers } from '../../server/db/schema'
import { createCalendar } from '../../server/services/calendars'
import {
  createTemplate,
  deleteTemplate,
  listAssignments,
  listTemplates,
  parseDateRange,
  setAssignments,
  updateTemplate,
} from '../../server/services/shifts'
import { buildShiftTemplateSchema } from '../../shared/schemas/shift'
import { createTestDb, createUser } from './helpers/db'

let db: Db
beforeAll(async () => {
  db = await createTestDb()
})

const template = (overrides: Record<string, unknown> = {}) =>
  buildShiftTemplateSchema().parse({
    name: 'Mañana',
    code: 'M',
    color: '#f59e0b',
    startTime: '06:00',
    endTime: '14:00',
    ...overrides,
  })

async function setup() {
  const owner = await createUser(db, 'Owner')
  const calendar = await createCalendar(db, owner.id, { name: 'Turnos' })
  return { owner, calendar }
}

async function addMember(calendarId: string, role: 'editor' | 'viewer') {
  const user = await createUser(db, role)
  await db.insert(calendarMembers).values({ calendarId, userId: user.id, role, color: '#123456' })
  return user
}

const range = { from: '2026-06-01', to: '2026-06-30' }

describe('plantillas de turno', () => {
  it('crea, lista, edita y marca los turnos nocturnos', async () => {
    const { owner, calendar } = await setup()
    const night = await createTemplate(
      db,
      owner.id,
      calendar.id,
      template({ name: 'Noche', code: 'N', startTime: '22:00', endTime: '06:00' }),
    )
    expect(night.crossesMidnight).toBe(true)
    const off = await createTemplate(
      db,
      owner.id,
      calendar.id,
      template({ name: 'Libre', code: 'L', startTime: null, endTime: null }),
    )
    expect(off).toMatchObject({ startTime: null, crossesMidnight: false })
    expect(await listTemplates(db, owner.id, calendar.id)).toHaveLength(2)

    const edited = await updateTemplate(
      db,
      owner.id,
      calendar.id,
      night.id,
      template({ code: 'N', name: 'Noche 2' }),
    )
    expect(edited).toMatchObject({ name: 'Noche 2', crossesMidnight: false })
  })

  it('no permite repetir el código (sin distinguir mayúsculas)', async () => {
    const { owner, calendar } = await setup()
    await createTemplate(db, owner.id, calendar.id, template())
    await expect(
      createTemplate(db, owner.id, calendar.id, template({ name: 'Otra', code: 'm' })),
    ).rejects.toMatchObject({ data: { code: 'shift_code_taken' } })
  })

  it('permisos: el lector ve pero no edita; un extraño no ve el calendario', async () => {
    const { owner, calendar } = await setup()
    const viewer = await addMember(calendar.id, 'viewer')
    const stranger = await createUser(db, 'Stranger')
    await createTemplate(db, owner.id, calendar.id, template())
    expect(await listTemplates(db, viewer.id, calendar.id)).toHaveLength(1)
    await expect(
      createTemplate(db, viewer.id, calendar.id, template({ code: 'X' })),
    ).rejects.toMatchObject({
      statusCode: 403,
    })
    await expect(listTemplates(db, stranger.id, calendar.id)).rejects.toMatchObject({
      statusCode: 404,
    })
  })

  it('no accede a plantillas de otro calendario', async () => {
    const { owner, calendar } = await setup()
    const other = await createCalendar(db, owner.id, { name: 'Otro' })
    const foreign = await createTemplate(db, owner.id, other.id, template())
    await expect(
      updateTemplate(db, owner.id, calendar.id, foreign.id, template()),
    ).rejects.toMatchObject({ data: { code: 'shift_not_found' } })
    await expect(deleteTemplate(db, owner.id, calendar.id, 'nope')).rejects.toMatchObject({
      statusCode: 404,
    })
  })
})

describe('asignación de turnos', () => {
  it('asigna, reemplaza y borra turnos por día', async () => {
    const { owner, calendar } = await setup()
    const morning = await createTemplate(db, owner.id, calendar.id, template())
    const night = await createTemplate(
      db,
      owner.id,
      calendar.id,
      template({ name: 'Noche', code: 'N', startTime: '22:00', endTime: '06:00' }),
    )
    await setAssignments(db, owner.id, calendar.id, {
      userId: owner.id,
      assignments: [
        { date: '2026-06-01', templateId: morning.id },
        { date: '2026-06-02', templateId: morning.id },
      ],
    })
    const result = await setAssignments(db, owner.id, calendar.id, {
      userId: owner.id,
      assignments: [
        { date: '2026-06-02', templateId: night.id },
        { date: '2026-06-01', templateId: null },
      ],
    })
    expect(result).toEqual({ updated: 1, cleared: 1 })
    expect(await listAssignments(db, owner.id, calendar.id, range)).toEqual([
      { userId: owner.id, date: '2026-06-02', templateId: night.id },
    ])
  })

  it('si una fecha se repite en el lote, gana la última', async () => {
    const { owner, calendar } = await setup()
    const morning = await createTemplate(db, owner.id, calendar.id, template())
    await setAssignments(db, owner.id, calendar.id, {
      userId: owner.id,
      assignments: [
        { date: '2026-06-05', templateId: morning.id },
        { date: '2026-06-05', templateId: null },
      ],
    })
    expect(await listAssignments(db, owner.id, calendar.id, range)).toEqual([])
  })

  it('filtra por rango y separa a cada miembro', async () => {
    const { owner, calendar } = await setup()
    const partner = await addMember(calendar.id, 'editor')
    const morning = await createTemplate(db, owner.id, calendar.id, template())
    for (const user of [owner, partner]) {
      await setAssignments(db, owner.id, calendar.id, {
        userId: user.id,
        assignments: [
          { date: '2026-05-31', templateId: morning.id },
          { date: '2026-06-10', templateId: morning.id },
        ],
      })
    }
    const list = await listAssignments(db, partner.id, calendar.id, range)
    expect(list.map((a) => a.userId).sort()).toEqual([owner.id, partner.id].sort())
    expect(list.every((a) => a.date === '2026-06-10')).toBe(true)
  })

  it('rechaza miembros ajenos, plantillas ajenas y lectores', async () => {
    const { owner, calendar } = await setup()
    const viewer = await addMember(calendar.id, 'viewer')
    const stranger = await createUser(db, 'Stranger')
    const other = await createCalendar(db, owner.id, { name: 'Otro' })
    const foreign = await createTemplate(db, owner.id, other.id, template())
    const mine = await createTemplate(db, owner.id, calendar.id, template())
    const one = (templateId: string) => [{ date: '2026-06-01', templateId }]

    await expect(
      setAssignments(db, owner.id, calendar.id, { userId: stranger.id, assignments: one(mine.id) }),
    ).rejects.toMatchObject({ data: { code: 'member_not_found' } })
    await expect(
      setAssignments(db, owner.id, calendar.id, { userId: owner.id, assignments: one(foreign.id) }),
    ).rejects.toMatchObject({ data: { code: 'shift_not_found' } })
    await expect(
      setAssignments(db, viewer.id, calendar.id, { userId: viewer.id, assignments: one(mine.id) }),
    ).rejects.toMatchObject({ statusCode: 403 })
  })

  it('al eliminar una plantilla desaparecen sus turnos', async () => {
    const { owner, calendar } = await setup()
    const morning = await createTemplate(db, owner.id, calendar.id, template())
    await setAssignments(db, owner.id, calendar.id, {
      userId: owner.id,
      assignments: [{ date: '2026-06-01', templateId: morning.id }],
    })
    await deleteTemplate(db, owner.id, calendar.id, morning.id)
    expect(await listAssignments(db, owner.id, calendar.id, range)).toEqual([])
    const rows = await db
      .select()
      .from(calendarMembers)
      .where(and(eq(calendarMembers.calendarId, calendar.id)))
    expect(rows).toHaveLength(1)
  })
})

describe('rango de fechas', () => {
  it('valida formato, orden y tamaño', () => {
    expect(parseDateRange('2026-06-01', '2026-06-30')).toEqual(range)
    for (const [from, to] of [
      ['2026-06-30', '2026-06-01'],
      ['2026-06-01', '2026-12-31'],
      ['2026-02-30', '2026-03-01'],
      ['x', 'y'],
      [undefined, undefined],
    ]) {
      expect(() => parseDateRange(from, to)).toThrow()
    }
  })
})

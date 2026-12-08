import { beforeAll, describe, expect, it } from 'vitest'
import type { Db } from '../../server/db'
import { createCalendar } from '../../server/services/calendars'
import {
  createEvent,
  deleteEvent,
  getEvent,
  listEvents,
  setAttendance,
  updateEvent,
} from '../../server/services/events'
import { acceptInvitation, createInvitation } from '../../server/services/invitations'
import { DEFAULT_EVENT_COLOR } from '../../shared/constants'
import { buildEventSchema, type EventInput } from '../../shared/schemas/event'
import { isHiddenFrom, redactEvent } from '../../shared/utils/event-privacy'
import { createTestDb, createUser } from './helpers/db'

let db: Db
beforeAll(async () => {
  db = await createTestDb()
})

const parse = (input: Record<string, unknown>): EventInput =>
  buildEventSchema().parse({ timezone: 'Europe/Madrid', ...input })

const secret = (overrides: Record<string, unknown> = {}) =>
  parse({
    title: 'Dentista secreto',
    description: 'Revisión confidencial',
    location: 'Clínica Norte',
    category: 'health',
    color: '#ef4444',
    start: '2026-03-10T10:00',
    end: '2026-03-10T11:00',
    private: true,
    ...overrides,
  })

const march = { from: new Date('2026-03-01T00:00:00Z'), to: new Date('2026-04-01T00:00:00Z') }

async function setup() {
  const owner = await createUser(db, 'Owner')
  const calendar = await createCalendar(db, owner.id, { name: 'Privado' })
  const join = async (role: 'editor' | 'viewer') => {
    const user = await createUser(db, role)
    const invitation = await createInvitation(db, owner.id, calendar.id, { role })
    await acceptInvitation(db, user, invitation.token)
    return user
  }
  return { owner, calendar, join, editor: await join('editor') }
}

const code = (promise: Promise<unknown>) =>
  promise.then(
    () => null,
    (e: { statusCode: number; data: { code: string } }) => ({
      status: e.statusCode,
      code: e.data.code,
    }),
  )

describe('privado por defecto', () => {
  it('los eventos son públicos salvo que se indique', async () => {
    const { owner, calendar } = await setup()
    const event = await createEvent(
      db,
      owner.id,
      calendar.id,
      parse({ title: 'X', start: '2026-03-10T10:00', end: '2026-03-10T11:00' }),
    )
    expect(event).toMatchObject({ private: false, masked: false, title: 'X' })
  })
})

describe('redactEvent', () => {
  it('el creador ve el detalle completo', async () => {
    const { editor, calendar } = await setup()
    const created = await createEvent(db, editor.id, calendar.id, secret())
    expect(created).toMatchObject({
      private: true,
      masked: false,
      title: 'Dentista secreto',
      description: 'Revisión confidencial',
      location: 'Clínica Norte',
      category: 'health',
      color: '#ef4444',
      createdBy: { id: editor.id },
    })
  })

  it('el resto, incluso el propietario, recibe solo el horario sin ningún campo sensible', async () => {
    const { owner, editor, calendar } = await setup()
    const viewer = await createUser(db, 'viewer')
    const invitation = await createInvitation(db, owner.id, calendar.id, { role: 'viewer' })
    await acceptInvitation(db, viewer, invitation.token)
    const created = await createEvent(db, editor.id, calendar.id, secret())
    await setAttendance(db, editor.id, calendar.id, created.id, 'going')

    for (const user of [owner, viewer]) {
      const [listed] = await listEvents(db, user.id, calendar.id, march)
      const detail = await getEvent(db, user.id, calendar.id, created.id)
      for (const dto of [listed!, detail]) {
        expect(dto).toMatchObject({
          id: created.id,
          title: '',
          description: null,
          location: null,
          category: 'other',
          color: DEFAULT_EVENT_COLOR,
          // Ni el color propio ni el del creador: delatarían quién es.
          customColor: null,
          memberColor: DEFAULT_EVENT_COLOR,
          createdBy: { id: '', name: '' },
          attendees: [],
          myStatus: null,
          recurrence: null,
          seriesId: null,
          occurrenceStart: null,
          private: true,
          masked: true,
          startsAt: created.startsAt,
          endsAt: created.endsAt,
        })
        const json = JSON.stringify(dto)
        for (const leak of [
          'Dentista',
          'confidencial',
          'Clínica',
          'health',
          '#ef4444',
          editor.id,
          editor.name,
        ]) {
          expect(json).not.toContain(leak)
        }
      }
    }
  })

  it('redactEvent es idempotente y no toca eventos públicos o propios', async () => {
    const { editor, calendar } = await setup()
    const mine = await createEvent(db, editor.id, calendar.id, secret())
    expect(redactEvent(mine, editor.id)).toBe(mine)
    const masked = redactEvent(mine, 'otro')
    expect(redactEvent(masked, 'otro')).toEqual(masked)
    expect(isHiddenFrom({ private: false, createdBy: { id: 'a' } }, 'b')).toBe(false)
  })

  it('el filtro por miembro no revela los privados ajenos', async () => {
    const { owner, editor, calendar } = await setup()
    await createEvent(db, editor.id, calendar.id, secret())
    const others = await listEvents(db, owner.id, calendar.id, { ...march, memberId: editor.id })
    expect(others).toHaveLength(0)
    const own = await listEvents(db, editor.id, calendar.id, { ...march, memberId: editor.id })
    expect(own).toHaveLength(1)
  })
})

describe('series privadas', () => {
  const series = (overrides: Record<string, unknown> = {}) =>
    secret({ recurrence: { freq: 'daily', interval: 1, count: 3 }, ...overrides })

  it('todas las ocurrencias y excepciones salen redactadas para los demás', async () => {
    const { owner, editor, calendar } = await setup()
    const master = await createEvent(db, editor.id, calendar.id, series())
    const edited = await updateEvent(
      db,
      editor.id,
      calendar.id,
      `${master.seriesId}@2026-03-11T09:00:00.000Z`,
      series({
        title: 'Cambiado secreto',
        start: '2026-03-11T10:00',
        end: '2026-03-11T11:00',
        recurrence: null,
        private: false,
      }),
      'single',
    )
    expect(edited).toMatchObject({ private: true, title: 'Cambiado secreto' })

    const asOwner = await listEvents(db, owner.id, calendar.id, march)
    expect(asOwner).toHaveLength(3)
    expect(asOwner.every((e) => e.masked && e.title === '')).toBe(true)
    expect(JSON.stringify(asOwner)).not.toMatch(/secreto|Clínica|confidencial/)
    const asCreator = await listEvents(db, editor.id, calendar.id, march)
    expect(asCreator.map((e) => e.title)).toEqual([
      'Dentista secreto',
      'Cambiado secreto',
      'Dentista secreto',
    ])

    const occurrence = await getEvent(
      db,
      owner.id,
      calendar.id,
      `${master.seriesId}@2026-03-12T09:00:00.000Z`,
    )
    expect(occurrence).toMatchObject({ masked: true, title: '' })
  })

  it('following conserva el flag y cambiar la serie completa lo propaga a las excepciones', async () => {
    const { owner, editor, calendar } = await setup()
    const master = await createEvent(db, editor.id, calendar.id, series())
    const following = await updateEvent(
      db,
      editor.id,
      calendar.id,
      `${master.seriesId}@2026-03-11T09:00:00.000Z`,
      series({ title: 'Nueva serie' }),
      'following',
    )
    expect(following.private).toBe(true)

    const rule = { freq: 'daily', interval: 1 }
    const other = await createEvent(
      db,
      editor.id,
      calendar.id,
      series({ title: 'Otra', recurrence: rule }),
    )
    await updateEvent(
      db,
      editor.id,
      calendar.id,
      `${other.seriesId}@2026-03-11T09:00:00.000Z`,
      series({ title: 'Exc', recurrence: null }),
      'single',
    )
    await updateEvent(
      db,
      editor.id,
      calendar.id,
      other.seriesId!,
      series({ title: 'Otra', private: false, recurrence: rule }),
      'all',
    )
    const visible = await listEvents(db, owner.id, calendar.id, march)
    expect(
      visible.some((e) => e.masked && e.title === '' && e.startsAt.startsWith('2026-03-10')),
    ).toBe(true)
    const publicOnes = (await listEvents(db, owner.id, calendar.id, march)).filter((e) => !e.masked)
    expect(publicOnes.map((e) => e.title)).toContain('Exc')
    expect(publicOnes.every((e) => !e.private)).toBe(true)
  })
})

describe('permisos sobre eventos privados ajenos', () => {
  it('no se pueden editar, borrar ni responder (ni siquiera el propietario)', async () => {
    const { owner, editor, calendar } = await setup()
    const created = await createEvent(db, editor.id, calendar.id, secret())
    const forbidden = { status: 403, code: 'event_private' }
    expect(
      await code(updateEvent(db, owner.id, calendar.id, created.id, secret({ title: 'Hack' }))),
    ).toEqual(forbidden)
    expect(await code(deleteEvent(db, owner.id, calendar.id, created.id))).toEqual(forbidden)
    expect(await code(setAttendance(db, owner.id, calendar.id, created.id, 'going'))).toEqual(
      forbidden,
    )
    expect(await getEvent(db, editor.id, calendar.id, created.id)).toMatchObject({
      title: 'Dentista secreto',
    })
  })

  it('un editor no puede volver privado un evento ajeno ni quitar la privacidad', async () => {
    const { owner, editor, calendar } = await setup()
    const open = await createEvent(
      db,
      owner.id,
      calendar.id,
      secret({ private: false, title: 'Abierto' }),
    )
    const updated = await updateEvent(
      db,
      editor.id,
      calendar.id,
      open.id,
      secret({ title: 'Abierto 2' }),
    )
    expect(updated).toMatchObject({ private: false, masked: false, title: 'Abierto 2' })

    const mine = await createEvent(db, editor.id, calendar.id, secret())
    const toggled = await updateEvent(
      db,
      editor.id,
      calendar.id,
      mine.id,
      secret({ private: false }),
    )
    expect(toggled.private).toBe(false)
  })

  it('los no miembros siguen recibiendo 404 y los privados no se filtran por serie ajena', async () => {
    const { editor, calendar } = await setup()
    const stranger = await createUser(db, 'stranger')
    const created = await createEvent(db, editor.id, calendar.id, secret())
    expect(await code(getEvent(db, stranger.id, calendar.id, created.id))).toEqual({
      status: 404,
      code: 'calendar_not_found',
    })
  })

  it('el creador puede borrar su evento privado', async () => {
    const { editor, calendar } = await setup()
    const created = await createEvent(db, editor.id, calendar.id, secret())
    await deleteEvent(db, editor.id, calendar.id, created.id)
    expect(await listEvents(db, editor.id, calendar.id, march)).toHaveLength(0)
  })
})

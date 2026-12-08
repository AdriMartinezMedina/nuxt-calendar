import { beforeAll, describe, expect, it } from 'vitest'
import type { Db } from '../../server/db'
import { createCalendar } from '../../server/services/calendars'
import {
  createEvent,
  deleteEvent,
  getEvent,
  listEvents,
  parseRange,
  setAttendance,
  updateEvent,
} from '../../server/services/events'
import { acceptInvitation, createInvitation } from '../../server/services/invitations'
import { buildEventSchema, type EventInput } from '../../shared/schemas/event'
import { createTestDb, createUser } from './helpers/db'

let db: Db
beforeAll(async () => {
  db = await createTestDb()
})

const parse = (input: Record<string, unknown>): EventInput =>
  buildEventSchema().parse({ timezone: 'Europe/Madrid', ...input })

const dinner = (overrides: Record<string, unknown> = {}) =>
  parse({ title: 'Cena', start: '2026-03-10T21:00', end: '2026-03-10T23:00', ...overrides })

const march = { from: new Date('2026-03-01T00:00:00Z'), to: new Date('2026-04-01T00:00:00Z') }

async function setup() {
  const owner = await createUser(db, 'Owner')
  const calendar = await createCalendar(db, owner.id, { name: 'Pareja' })
  const join = async (role: 'editor' | 'viewer') => {
    const user = await createUser(db, role)
    const invitation = await createInvitation(db, owner.id, calendar.id, { role })
    await acceptInvitation(db, user, invitation.token)
    return user
  }
  return { owner, calendar, join }
}

describe('createEvent / getEvent', () => {
  it('guarda la hora de pared en UTC y usa el color del creador por defecto', async () => {
    const { owner, calendar } = await setup()
    const created = await createEvent(db, owner.id, calendar.id, dinner({ location: 'Casa' }))
    expect(created).toMatchObject({
      title: 'Cena',
      location: 'Casa',
      startsAt: '2026-03-10T20:00:00.000Z',
      endsAt: '2026-03-10T22:00:00.000Z',
      color: '#ef4444',
      category: 'other',
      createdBy: { id: owner.id },
      myStatus: null,
    })
    expect(await getEvent(db, owner.id, calendar.id, created.id)).toEqual(created)
  })

  it('respeta el color explícito del evento', async () => {
    const { owner, calendar } = await setup()
    const created = await createEvent(db, owner.id, calendar.id, dinner({ color: '#10b981' }))
    expect(created).toMatchObject({
      color: '#10b981',
      customColor: '#10b981',
      memberColor: '#ef4444',
    })
  })

  it('un evento de todo el día ocupa días completos en UTC con fin exclusivo', async () => {
    const { owner, calendar } = await setup()
    const created = await createEvent(
      db,
      owner.id,
      calendar.id,
      parse({ title: 'Viaje', allDay: true, start: '2026-03-10', end: '2026-03-12' }),
    )
    expect(created.startsAt).toBe('2026-03-10T00:00:00.000Z')
    expect(created.endsAt).toBe('2026-03-13T00:00:00.000Z')
  })

  it('un lector no puede crear; un editor sí', async () => {
    const { calendar, join } = await setup()
    const viewer = await join('viewer')
    const editor = await join('editor')
    await expect(createEvent(db, viewer.id, calendar.id, dinner())).rejects.toMatchObject({
      statusCode: 403,
    })
    await expect(createEvent(db, editor.id, calendar.id, dinner())).resolves.toBeTruthy()
  })

  it('un no miembro recibe 404 y no ve nada', async () => {
    const { owner, calendar } = await setup()
    const created = await createEvent(db, owner.id, calendar.id, dinner())
    const stranger = await createUser(db, 'Stranger')
    await expect(listEvents(db, stranger.id, calendar.id, march)).rejects.toMatchObject({
      statusCode: 404,
    })
    await expect(getEvent(db, stranger.id, calendar.id, created.id)).rejects.toMatchObject({
      statusCode: 404,
    })
    await expect(createEvent(db, stranger.id, calendar.id, dinner())).rejects.toMatchObject({
      statusCode: 404,
    })
  })

  it('no accede a un evento a través de otro calendario', async () => {
    const { owner, calendar } = await setup()
    const other = await createCalendar(db, owner.id, { name: 'Otro' })
    const created = await createEvent(db, owner.id, calendar.id, dinner())
    await expect(getEvent(db, owner.id, other.id, created.id)).rejects.toMatchObject({
      statusCode: 404,
    })
    await expect(getEvent(db, owner.id, calendar.id, 'no-uuid')).rejects.toMatchObject({
      statusCode: 404,
    })
  })
})

describe('listEvents', () => {
  it('devuelve solo los eventos que solapan con el rango, ordenados', async () => {
    const { owner, calendar } = await setup()
    await createEvent(
      db,
      owner.id,
      calendar.id,
      dinner({ title: 'B', start: '2026-03-20T10:00', end: '2026-03-20T11:00' }),
    )
    await createEvent(
      db,
      owner.id,
      calendar.id,
      dinner({ title: 'A', start: '2026-03-05T10:00', end: '2026-03-05T11:00' }),
    )
    await createEvent(
      db,
      owner.id,
      calendar.id,
      dinner({ title: 'Fuera', start: '2026-05-05T10:00', end: '2026-05-05T11:00' }),
    )
    await createEvent(
      db,
      owner.id,
      calendar.id,
      dinner({ title: 'Solapa', start: '2026-02-28T22:00', end: '2026-03-01T02:00' }),
    )
    const list = await listEvents(db, owner.id, calendar.id, march)
    expect(list.map((e) => e.title)).toEqual(['Solapa', 'A', 'B'])
  })

  it('el fin del evento es exclusivo: no aparece en un rango que empieza justo cuando termina', async () => {
    const { owner, calendar } = await setup()
    // Termina a las 00:00 UTC del 1 de marzo.
    await createEvent(
      db,
      owner.id,
      calendar.id,
      dinner({ title: 'Termina justo', start: '2026-02-28T23:00', end: '2026-03-01T01:00' }),
    )
    const starting = (from: string, to: string) =>
      listEvents(db, owner.id, calendar.id, { from: new Date(from), to: new Date(to) })
    expect(await starting('2026-03-01T00:00:00Z', '2026-03-02T00:00:00Z')).toHaveLength(0)
    expect(await starting('2026-02-28T23:59:00Z', '2026-03-02T00:00:00Z')).toHaveLength(1)
  })
  it('filtra por miembro creador', async () => {
    const { owner, calendar, join } = await setup()
    const editor = await join('editor')
    await createEvent(db, owner.id, calendar.id, dinner({ title: 'Mío' }))
    await createEvent(db, editor.id, calendar.id, dinner({ title: 'Suyo' }))
    const list = await listEvents(db, owner.id, calendar.id, { ...march, memberId: editor.id })
    expect(list.map((e) => e.title)).toEqual(['Suyo'])
    expect(list[0]!.color).toBe('#3b82f6')
  })
})

describe('parseRange', () => {
  it('rechaza fechas inválidas, invertidas o demasiado largas', () => {
    expect(() => parseRange('x', '2026-01-01')).toThrow()
    expect(() => parseRange('2026-02-01', '2026-01-01')).toThrow()
    expect(() => parseRange('2026-01-01', '2027-01-01')).toThrow()
    expect(() => parseRange(undefined, undefined)).toThrow()
    expect(parseRange('2026-01-01', '2026-02-01').from).toEqual(new Date('2026-01-01'))
  })
})

describe('updateEvent / deleteEvent', () => {
  it('un editor puede modificar y borrar eventos de otro miembro', async () => {
    const { owner, calendar, join } = await setup()
    const editor = await join('editor')
    const created = await createEvent(db, owner.id, calendar.id, dinner())
    const updated = await updateEvent(
      db,
      editor.id,
      calendar.id,
      created.id,
      dinner({ title: 'Comida' }),
    )
    expect(updated.title).toBe('Comida')
    await deleteEvent(db, editor.id, calendar.id, created.id)
    await expect(getEvent(db, owner.id, calendar.id, created.id)).rejects.toMatchObject({
      statusCode: 404,
    })
  })

  it('un lector no puede modificar ni borrar', async () => {
    const { owner, calendar, join } = await setup()
    const viewer = await join('viewer')
    const created = await createEvent(db, owner.id, calendar.id, dinner())
    await expect(
      updateEvent(db, viewer.id, calendar.id, created.id, dinner()),
    ).rejects.toMatchObject({
      statusCode: 403,
    })
    await expect(deleteEvent(db, viewer.id, calendar.id, created.id)).rejects.toMatchObject({
      statusCode: 403,
    })
  })
})

describe('setAttendance', () => {
  it('cualquier miembro responde por sí mismo y puede cambiar su respuesta', async () => {
    const { owner, calendar, join } = await setup()
    const viewer = await join('viewer')
    const created = await createEvent(db, owner.id, calendar.id, dinner())
    const first = await setAttendance(db, viewer.id, calendar.id, created.id, 'maybe')
    expect(first.myStatus).toBe('maybe')
    const second = await setAttendance(db, viewer.id, calendar.id, created.id, 'going')
    expect(second.attendees).toEqual([{ userId: viewer.id, name: viewer.name, status: 'going' }])
    const asOwner = await getEvent(db, owner.id, calendar.id, created.id)
    expect(asOwner.myStatus).toBeNull()
    expect(asOwner.attendees).toHaveLength(1)
  })

  it('un no miembro no puede responder', async () => {
    const { owner, calendar } = await setup()
    const created = await createEvent(db, owner.id, calendar.id, dinner())
    const stranger = await createUser(db, 'Stranger')
    await expect(
      setAttendance(db, stranger.id, calendar.id, created.id, 'going'),
    ).rejects.toMatchObject({ statusCode: 404 })
  })
})

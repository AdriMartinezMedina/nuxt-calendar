import { beforeAll, describe, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'
import type { Db } from '../../server/db'
import { availabilityBlocks, calendarMembers } from '../../server/db/schema'
import { listActivity } from '../../server/services/activity'
import {
  currentStatuses,
  deleteAvailability,
  listAvailability,
  parseInstantRange,
  setAvailability,
} from '../../server/services/availability'
import { createCalendar } from '../../server/services/calendars'
import { buildAvailabilitySchema } from '../../shared/schemas/availability'
import { createTestDb, createUser } from './helpers/db'

let db: Db
beforeAll(async () => {
  db = await createTestDb()
})

const input = (startsAt: string, endsAt: string, extra: Record<string, unknown> = {}) =>
  buildAvailabilitySchema().parse({ status: 'busy', startsAt, endsAt, ...extra })

const WIDE = { from: new Date('2030-01-01T00:00:00Z'), to: new Date('2030-03-01T00:00:00Z') }
const now = new Date('2030-06-01T00:00:00Z')

async function setup() {
  const owner = await createUser(db, 'Owner')
  const calendar = await createCalendar(db, owner.id, { name: 'Disponibilidad' })
  const viewer = await createUser(db, 'viewer')
  await db
    .insert(calendarMembers)
    .values({ calendarId: calendar.id, userId: viewer.id, role: 'viewer', color: '#123456' })
  return { owner, viewer, calendar }
}

const mine = async (calendarId: string, userId: string) =>
  (await listAvailability(db, userId, calendarId, WIDE))
    .filter((b) => b.userId === userId)
    .map((b) => [b.status, b.startsAt, b.endsAt])

describe('disponibilidad: permisos y privacidad', () => {
  it('un lector puede fijar la suya, y los demás solo ven estado y horario, nunca la nota', async () => {
    const { owner, viewer, calendar } = await setup()
    const created = await setAvailability(
      db,
      viewer.id,
      calendar.id,
      input('2030-01-10T10:00:00Z', '2030-01-10T12:00:00Z', { note: 'Dentista' }),
    )
    expect(created.note).toBe('Dentista')

    const own = await listAvailability(db, viewer.id, calendar.id, WIDE)
    expect(own[0]!.note).toBe('Dentista')
    const seenByOwner = await listAvailability(db, owner.id, calendar.id, WIDE)
    expect(seenByOwner).toHaveLength(1)
    expect(seenByOwner[0]).toMatchObject({ userId: viewer.id, status: 'busy', note: null })
    expect(JSON.stringify(seenByOwner)).not.toContain('Dentista')
  })

  it('solo el autor borra su bloque; ni siquiera un propietario borra el ajeno', async () => {
    const { owner, viewer, calendar } = await setup()
    const block = await setAvailability(
      db,
      viewer.id,
      calendar.id,
      input('2030-01-10T10:00:00Z', '2030-01-10T12:00:00Z'),
    )
    await expect(deleteAvailability(db, owner.id, calendar.id, block.id)).rejects.toMatchObject({
      statusCode: 403,
    })
    await deleteAvailability(db, viewer.id, calendar.id, block.id)
    expect(await listAvailability(db, owner.id, calendar.id, WIDE)).toHaveLength(0)
    await expect(deleteAvailability(db, viewer.id, calendar.id, block.id)).rejects.toMatchObject({
      statusCode: 404,
    })
    await expect(deleteAvailability(db, viewer.id, calendar.id, 'no-uuid')).rejects.toMatchObject({
      statusCode: 404,
    })
  })

  it('un no miembro recibe 404 en todo', async () => {
    const { calendar } = await setup()
    const stranger = await createUser(db, 'stranger')
    await expect(listAvailability(db, stranger.id, calendar.id, WIDE)).rejects.toMatchObject({
      statusCode: 404,
    })
    await expect(
      setAvailability(
        db,
        stranger.id,
        calendar.id,
        input('2030-01-10T10:00:00Z', '2030-01-10T12:00:00Z'),
      ),
    ).rejects.toMatchObject({ statusCode: 404 })
    await expect(
      deleteAvailability(db, stranger.id, calendar.id, crypto.randomUUID()),
    ).rejects.toMatchObject({
      statusCode: 404,
    })
  })

  it('no se puede borrar un bloque de otro calendario', async () => {
    const { owner, calendar } = await setup()
    const other = await createCalendar(db, owner.id, { name: 'Otro' })
    const block = await setAvailability(
      db,
      owner.id,
      calendar.id,
      input('2030-01-10T10:00:00Z', '2030-01-10T12:00:00Z'),
    )
    await expect(deleteAvailability(db, owner.id, other.id, block.id)).rejects.toMatchObject({
      statusCode: 404,
    })
  })
})

describe('disponibilidad: solapes', () => {
  it('el bloque nuevo recorta, elimina o parte los existentes del mismo usuario', async () => {
    const { owner, calendar } = await setup()
    const set = (from: string, to: string, status = 'busy') =>
      setAvailability(db, owner.id, calendar.id, input(from, to, { status }), now)
    await set('2030-01-10T08:00:00Z', '2030-01-10T14:00:00Z', 'dnd')
    await set('2030-01-10T10:00:00Z', '2030-01-10T12:00:00Z', 'busy')
    expect(await mine(calendar.id, owner.id)).toEqual([
      ['dnd', '2030-01-10T08:00:00.000Z', '2030-01-10T10:00:00.000Z'],
      ['busy', '2030-01-10T10:00:00.000Z', '2030-01-10T12:00:00.000Z'],
      ['dnd', '2030-01-10T12:00:00.000Z', '2030-01-10T14:00:00.000Z'],
    ])

    await set('2030-01-10T09:00:00Z', '2030-01-10T13:00:00Z', 'available')
    expect(await mine(calendar.id, owner.id)).toEqual([
      ['dnd', '2030-01-10T08:00:00.000Z', '2030-01-10T09:00:00.000Z'],
      ['available', '2030-01-10T09:00:00.000Z', '2030-01-10T13:00:00.000Z'],
      ['dnd', '2030-01-10T13:00:00.000Z', '2030-01-10T14:00:00.000Z'],
    ])

    await set('2030-01-10T00:00:00Z', '2030-01-11T00:00:00Z')
    expect(await mine(calendar.id, owner.id)).toEqual([
      ['busy', '2030-01-10T00:00:00.000Z', '2030-01-11T00:00:00.000Z'],
    ])
  })

  it('no toca los bloques de otros usuarios', async () => {
    const { owner, viewer, calendar } = await setup()
    await setAvailability(
      db,
      viewer.id,
      calendar.id,
      input('2030-01-10T08:00:00Z', '2030-01-10T14:00:00Z'),
    )
    await setAvailability(
      db,
      owner.id,
      calendar.id,
      input('2030-01-10T09:00:00Z', '2030-01-10T10:00:00Z'),
    )
    expect(await mine(calendar.id, viewer.id)).toEqual([
      ['busy', '2030-01-10T08:00:00.000Z', '2030-01-10T14:00:00.000Z'],
    ])
  })
})

describe('disponibilidad: límites', () => {
  it('rechaza más de 200 bloques activos por usuario y calendario, pero permite reemplazar', async () => {
    const { owner, viewer, calendar } = await setup()
    const base = Date.parse('2030-06-02T00:00:00Z')
    const hour = 3_600_000
    await db.insert(availabilityBlocks).values(
      Array.from({ length: 200 }, (_, i) => ({
        calendarId: calendar.id,
        userId: owner.id,
        status: 'busy' as const,
        startsAt: new Date(base + i * 2 * hour),
        endsAt: new Date(base + i * 2 * hour + hour),
      })),
    )
    const free = (i: number) =>
      input(
        new Date(base + i * 2 * hour + hour).toISOString(),
        new Date(base + i * 2 * hour + 2 * hour).toISOString(),
      )
    await expect(setAvailability(db, owner.id, calendar.id, free(0), now)).rejects.toMatchObject({
      statusCode: 422,
      data: { code: 'availability_limit' },
    })
    const replacing = input(new Date(base).toISOString(), new Date(base + hour).toISOString(), {
      status: 'dnd',
    })
    await setAvailability(db, owner.id, calendar.id, replacing, now)
    const n = await db.$count(availabilityBlocks, eq(availabilityBlocks.userId, owner.id))
    expect(n).toBe(200)
    // otro usuario del mismo calendario tiene su propio cupo
    await setAvailability(db, viewer.id, calendar.id, free(0), now)
  })

  it('valida el rango de consulta', () => {
    expect(() => parseInstantRange('x', 'y')).toThrow()
    expect(() => parseInstantRange('2030-01-02T00:00:00Z', '2030-01-01T00:00:00Z')).toThrow()
    expect(() => parseInstantRange('2030-01-01T00:00:00Z', '2030-06-01T00:00:00Z')).toThrow()
    expect(parseInstantRange('2030-01-01T00:00:00Z', '2030-01-31T00:00:00Z').to).toEqual(
      new Date('2030-01-31T00:00:00Z'),
    )
  })

  it('la consulta devuelve solo los bloques que tocan el rango', async () => {
    const { owner, calendar } = await setup()
    await setAvailability(
      db,
      owner.id,
      calendar.id,
      input('2030-01-10T10:00:00Z', '2030-01-10T12:00:00Z'),
    )
    const q = (from: string, to: string) =>
      listAvailability(db, owner.id, calendar.id, { from: new Date(from), to: new Date(to) })
    expect(await q('2030-01-10T11:00:00Z', '2030-01-10T11:30:00Z')).toHaveLength(1)
    expect(await q('2030-01-10T12:00:00Z', '2030-01-10T13:00:00Z')).toHaveLength(0)
    expect(await q('2030-01-10T08:00:00Z', '2030-01-10T10:00:00Z')).toHaveLength(0)
  })
})

describe('disponibilidad: estado actual y actividad', () => {
  it('currentStatuses resuelve el estado de cada miembro con prioridad dnd > busy', async () => {
    const { owner, viewer, calendar } = await setup()
    await setAvailability(
      db,
      owner.id,
      calendar.id,
      input('2030-01-10T10:00:00Z', '2030-01-10T12:00:00Z', { status: 'busy' }),
    )
    await setAvailability(
      db,
      viewer.id,
      calendar.id,
      input('2030-01-10T10:00:00Z', '2030-01-10T12:00:00Z', { status: 'dnd' }),
    )
    expect(await currentStatuses(db, calendar.id, new Date('2030-01-10T11:00:00Z'))).toEqual({
      [owner.id]: 'busy',
      [viewer.id]: 'dnd',
    })
    expect(await currentStatuses(db, calendar.id, new Date('2030-01-10T12:00:00Z'))).toEqual({
      [owner.id]: 'available',
      [viewer.id]: 'available',
    })
  })

  it('registra la actividad sin la nota', async () => {
    const { owner, calendar } = await setup()
    const block = await setAvailability(
      db,
      owner.id,
      calendar.id,
      input('2030-01-10T10:00:00Z', '2030-01-10T12:00:00Z', { note: 'secreto' }),
    )
    await deleteAvailability(db, owner.id, calendar.id, block.id)
    const page = await listActivity(db, owner.id, calendar.id)
    const entries = page.data.filter((e) => e.entityType === 'availability')
    expect(entries.map((e) => e.action)).toEqual(['deleted', 'created'])
    expect(entries[0]!.metadata).toMatchObject({ status: 'busy' })
    expect(JSON.stringify(entries)).not.toContain('secreto')
  })
})

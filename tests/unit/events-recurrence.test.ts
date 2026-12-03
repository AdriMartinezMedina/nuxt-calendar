import { beforeAll, describe, expect, it } from 'vitest'
import type { Db } from '../../server/db'
import { createCalendar } from '../../server/services/calendars'
import {
  createEvent,
  deleteEvent,
  listEvents,
  setAttendance,
  updateEvent,
} from '../../server/services/events'
import { buildEventSchema, type EventInput } from '../../shared/schemas/event'
import { createTestDb, createUser } from './helpers/db'

let db: Db
beforeAll(async () => {
  db = await createTestDb()
})

const parse = (input: Record<string, unknown>): EventInput =>
  buildEventSchema().parse({ timezone: 'Europe/Madrid', ...input })

// Lunes 2 de marzo de 2026, 10:00-11:00 en Madrid (09:00Z).
const standup = (overrides: Record<string, unknown> = {}) =>
  parse({
    title: 'Standup',
    start: '2026-03-02T10:00',
    end: '2026-03-02T11:00',
    recurrence: { freq: 'daily', interval: 1 },
    ...overrides,
  })

const week = { from: new Date('2026-03-02T00:00:00Z'), to: new Date('2026-03-09T00:00:00Z') }

async function setup(input = standup()) {
  const owner = await createUser(db, 'Owner')
  const calendar = await createCalendar(db, owner.id, { name: 'Serie' })
  await createEvent(db, owner.id, calendar.id, input)
  const list = () => listEvents(db, owner.id, calendar.id, week)
  return { owner, calendar, list, first: (await list())[0]! }
}

const titles = (list: { title: string }[]) => list.map((e) => e.title)
const day = (e: { startsAt: string }) => e.startsAt.slice(0, 10)

describe('series: listado', () => {
  it('expande la serie en ocurrencias con id virtual y datos de la serie', async () => {
    const { list, first } = await setup()
    const events = await list()
    expect(events).toHaveLength(7)
    expect(first.id).toBe(`${first.seriesId}@2026-03-02T09:00:00.000Z`)
    expect(first.recurrence).toEqual({ freq: 'daily', interval: 1 })
    expect(first.occurrenceStart).toBe(first.startsAt)
  })

  it('el filtro por miembro afecta a las series', async () => {
    const { owner, calendar } = await setup()
    const other = await createUser(db, 'Other')
    expect(await listEvents(db, owner.id, calendar.id, { ...week, memberId: other.id })).toEqual([])
  })
})

describe('series: editar', () => {
  it('solo esta: crea una excepción y respeta el resto', async () => {
    const { owner, calendar, list } = await setup()
    const target = (await list())[2]!
    const updated = await updateEvent(
      db,
      owner.id,
      calendar.id,
      target.id,
      parse({ title: 'Especial', start: '2026-03-04T12:00', end: '2026-03-04T13:00' }),
      'single',
    )
    expect(updated.recurrence).toBeNull()
    expect(updated.seriesId).toBe(target.seriesId)
    const events = await list()
    expect(events).toHaveLength(7)
    expect(titles(events).filter((t) => t === 'Especial')).toHaveLength(1)
    expect(events.find((e) => e.title === 'Especial')!.startsAt).toBe('2026-03-04T11:00:00.000Z')
  })

  it('editar dos veces la misma ocurrencia reutiliza la excepción', async () => {
    const { owner, calendar, list } = await setup()
    const target = (await list())[1]!
    const edit = (title: string) =>
      updateEvent(
        db,
        owner.id,
        calendar.id,
        target.id,
        parse({ title, start: '2026-03-03T10:00', end: '2026-03-03T11:00' }),
        'single',
      )
    await edit('Uno')
    await edit('Dos')
    expect(titles(await list()).filter((t) => t === 'Dos')).toHaveLength(1)
    expect(titles(await list())).not.toContain('Uno')
    expect(await list()).toHaveLength(7)
  })

  it('este y siguientes: parte la serie en dos', async () => {
    const { owner, calendar, list } = await setup()
    const target = (await list())[3]!
    await updateEvent(
      db,
      owner.id,
      calendar.id,
      target.id,
      standup({ title: 'Nuevo', start: '2026-03-05T16:00', end: '2026-03-05T17:00' }),
      'following',
    )
    const events = await list()
    expect(events).toHaveLength(7)
    expect(titles(events).slice(0, 3)).toEqual(['Standup', 'Standup', 'Standup'])
    expect(titles(events).slice(3)).toEqual(['Nuevo', 'Nuevo', 'Nuevo', 'Nuevo'])
    expect(events[3]!.startsAt).toBe('2026-03-05T15:00:00.000Z')
  })

  it('este y siguientes ajusta count restante', async () => {
    const { owner, calendar, list } = await setup(
      standup({ recurrence: { freq: 'daily', interval: 1, count: 5 } }),
    )
    const target = (await list())[2]!
    await updateEvent(
      db,
      owner.id,
      calendar.id,
      target.id,
      standup({
        title: 'Resto',
        start: '2026-03-04T10:00',
        end: '2026-03-04T11:00',
        recurrence: { freq: 'daily', interval: 1, count: 5 },
      }),
      'following',
    )
    const events = await list()
    expect(events).toHaveLength(5)
    expect(titles(events)).toEqual(['Standup', 'Standup', 'Resto', 'Resto', 'Resto'])
  })

  it('toda la serie: desplaza la hora y descarta excepciones', async () => {
    const { owner, calendar, list } = await setup()
    const [, second, third] = await list()
    await updateEvent(
      db,
      owner.id,
      calendar.id,
      second!.id,
      parse({ title: 'Otra', start: '2026-03-03T10:00', end: '2026-03-03T11:00' }),
      'single',
    )
    await updateEvent(
      db,
      owner.id,
      calendar.id,
      third!.id,
      standup({ title: 'Tarde', start: '2026-03-04T18:00', end: '2026-03-04T19:00' }),
      'all',
    )
    const events = await list()
    expect(titles(events)).toEqual(Array(7).fill('Tarde'))
    expect(events.map(day)).toEqual([
      '2026-03-02',
      '2026-03-03',
      '2026-03-04',
      '2026-03-05',
      '2026-03-06',
      '2026-03-07',
      '2026-03-08',
    ])
    expect(events[0]!.startsAt).toBe('2026-03-02T17:00:00.000Z')
  })

  it('rechaza una ocurrencia posterior al fin de la serie', async () => {
    const { owner, calendar, first } = await setup(
      standup({ recurrence: { freq: 'daily', interval: 1, count: 3 } }),
    )
    await expect(
      deleteEvent(
        db,
        owner.id,
        calendar.id,
        `${first.seriesId}@2026-03-09T09:00:00.000Z`,
        'single',
      ),
    ).rejects.toMatchObject({ data: { code: 'invalid_occurrence' } })
  })

  it('rechaza una ocurrencia que no pertenece a la serie', async () => {
    const { owner, calendar, first } = await setup()
    await expect(
      updateEvent(
        db,
        owner.id,
        calendar.id,
        `${first.seriesId}@2026-03-02T09:30:00.000Z`,
        standup(),
        'single',
      ),
    ).rejects.toMatchObject({ data: { code: 'invalid_occurrence' } })
  })
})

describe('series: eliminar', () => {
  it('solo esta: cancela una ocurrencia y no reaparece', async () => {
    const { owner, calendar, list } = await setup()
    const target = (await list())[1]!
    await deleteEvent(db, owner.id, calendar.id, target.id, 'single')
    expect((await list()).map(day)).not.toContain('2026-03-03')
    expect(await list()).toHaveLength(6)
  })

  it('cancelar una excepción ya editada la elimina del calendario', async () => {
    const { owner, calendar, list } = await setup()
    const target = (await list())[1]!
    const exception = await updateEvent(
      db,
      owner.id,
      calendar.id,
      target.id,
      parse({ title: 'X', start: '2026-03-03T10:00', end: '2026-03-03T11:00' }),
      'single',
    )
    await deleteEvent(db, owner.id, calendar.id, exception.id)
    expect(await list()).toHaveLength(6)
  })

  it('este y siguientes: corta la serie', async () => {
    const { owner, calendar, list } = await setup()
    await deleteEvent(db, owner.id, calendar.id, (await list())[3]!.id, 'following')
    expect((await list()).map(day)).toEqual(['2026-03-02', '2026-03-03', '2026-03-04'])
  })

  it('este y siguientes desde la primera borra la serie entera', async () => {
    const { owner, calendar, list, first } = await setup()
    await deleteEvent(db, owner.id, calendar.id, first.id, 'following')
    expect(await list()).toEqual([])
  })

  it('toda la serie', async () => {
    const { owner, calendar, list, first } = await setup()
    await deleteEvent(db, owner.id, calendar.id, first.id, 'all')
    expect(await list()).toEqual([])
  })
})

describe('series: asistencia', () => {
  it('la respuesta a una ocurrencia vale para toda la serie', async () => {
    const { owner, calendar, list } = await setup()
    await setAttendance(db, owner.id, calendar.id, (await list())[4]!.id, 'going')
    expect((await list()).every((e) => e.myStatus === 'going')).toBe(true)
  })
})

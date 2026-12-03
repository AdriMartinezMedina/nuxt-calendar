import { beforeAll, describe, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'
import type { Db } from '../../server/db'
import { calendarMembers, eventAttendees, events } from '../../server/db/schema'
import { listActivity } from '../../server/services/activity'
import { createCalendar } from '../../server/services/calendars'
import { getEvent } from '../../server/services/events'
import {
  confirmPoll,
  createPoll,
  deletePoll,
  getPoll,
  listPolls,
  setVotes,
  updatePoll,
} from '../../server/services/polls'
import { buildPollSchema } from '../../shared/schemas/poll'
import { createTestDb, createUser } from './helpers/db'

let db: Db
beforeAll(async () => {
  db = await createTestDb()
})

const slot = (day: number, hour = 20) => ({
  startsAt: `2030-03-${String(day).padStart(2, '0')}T${hour}:00:00Z`,
  endsAt: `2030-03-${String(day).padStart(2, '0')}T${hour + 2}:00:00Z`,
})
const planInput = (days = [1, 2, 3], extra: Record<string, unknown> = {}) =>
  buildPollSchema().parse({
    title: 'Cena',
    timezone: 'Europe/Madrid',
    options: days.map((day) => slot(day)),
    ...extra,
  })

async function addMember(calendarId: string, role: 'editor' | 'viewer', name: string) {
  const user = await createUser(db, name)
  await db.insert(calendarMembers).values({
    calendarId,
    userId: user.id,
    role,
    color: `#${Math.random().toString(16).slice(2, 8).padEnd(6, '0')}`,
  })
  return user
}

async function setup() {
  const owner = await createUser(db, 'Owner')
  const calendar = await createCalendar(db, owner.id, { name: 'Planes' })
  const editor = await addMember(calendar.id, 'editor', 'editor')
  const viewer = await addMember(calendar.id, 'viewer', 'viewer')
  return { owner, editor, viewer, calendar }
}

describe('planes: crear y consultar', () => {
  it('un editor crea el plan y todos los miembros lo ven; un lector no puede crear', async () => {
    const { editor, viewer, calendar } = await setup()
    const poll = await createPoll(db, editor.id, calendar.id, planInput())
    expect(poll).toMatchObject({ title: 'Cena', status: 'open', eventId: null, bestOptionId: null })
    expect(poll.options.map((o) => o.startsAt)).toEqual([
      '2030-03-01T20:00:00.000Z',
      '2030-03-02T20:00:00.000Z',
      '2030-03-03T20:00:00.000Z',
    ])
    expect(poll.missing).toHaveLength(3)

    expect((await listPolls(db, viewer.id, calendar.id)).map((p) => p.id)).toEqual([poll.id])
    await expect(createPoll(db, viewer.id, calendar.id, planInput())).rejects.toMatchObject({
      statusCode: 403,
    })
  })

  it('un no miembro recibe 404 y un plan inexistente o de otro calendario también', async () => {
    const { owner, calendar } = await setup()
    const other = await setup()
    const outsider = await createUser(db, 'outsider')
    const poll = await createPoll(db, owner.id, calendar.id, planInput())
    await expect(listPolls(db, outsider.id, calendar.id)).rejects.toMatchObject({ statusCode: 404 })
    await expect(getPoll(db, outsider.id, calendar.id, poll.id)).rejects.toMatchObject({
      statusCode: 404,
    })
    await expect(getPoll(db, other.owner.id, other.calendar.id, poll.id)).rejects.toMatchObject({
      statusCode: 404,
      data: { code: 'poll_not_found' },
    })
    await expect(getPoll(db, owner.id, calendar.id, 'no-uuid')).rejects.toMatchObject({
      statusCode: 404,
    })
  })
})

describe('planes: votos', () => {
  it('un lector vota, sustituye su voto y el resumen calcula recuentos, mejor opción y faltantes', async () => {
    const { owner, editor, viewer, calendar } = await setup()
    const poll = await createPoll(db, owner.id, calendar.id, planInput())
    const [a, b, c] = poll.options.map((o) => o.id)

    await setVotes(db, viewer.id, calendar.id, poll.id, {
      votes: [
        { optionId: a!, vote: 'yes' },
        { optionId: b!, vote: 'maybe' },
      ],
    })
    await setVotes(db, editor.id, calendar.id, poll.id, {
      votes: [
        { optionId: b!, vote: 'yes' },
        { optionId: c!, vote: 'no' },
      ],
    })
    let current = await getPoll(db, viewer.id, calendar.id, poll.id)
    expect(current.options.map((o) => o.counts)).toEqual([
      { yes: 1, maybe: 0, no: 0 },
      { yes: 1, maybe: 1, no: 0 },
      { yes: 0, maybe: 0, no: 1 },
    ])
    expect(current.bestOptionId).toBe(b)
    expect(current.myVotes).toEqual({ [a!]: 'yes', [b!]: 'maybe' })
    expect(current.missing.map((m) => m.userId)).toEqual([owner.id])
    expect(current.options[1]!.votes.map((v) => v.name).sort()).toHaveLength(2)

    await setVotes(db, viewer.id, calendar.id, poll.id, {
      votes: [
        { optionId: a!, vote: 'no' },
        { optionId: b!, vote: 'yes' },
      ],
    })
    current = await getPoll(db, viewer.id, calendar.id, poll.id)
    expect(current.myVotes).toEqual({ [a!]: 'no', [b!]: 'yes' })
    expect(current.options[0]!.counts).toEqual({ yes: 0, maybe: 0, no: 1 })
    expect(current.options[1]!.counts.yes).toBe(2)
  })

  it('rechaza opciones ajenas al plan y no deja votar a un no miembro', async () => {
    const { owner, viewer, calendar } = await setup()
    const poll = await createPoll(db, owner.id, calendar.id, planInput())
    const other = await createPoll(db, owner.id, calendar.id, planInput([5, 6]))
    await expect(
      setVotes(db, viewer.id, calendar.id, poll.id, {
        votes: [{ optionId: other.options[0]!.id, vote: 'yes' }],
      }),
    ).rejects.toMatchObject({ statusCode: 422, data: { code: 'poll_invalid_option' } })
    const outsider = await createUser(db, 'outsider')
    await expect(
      setVotes(db, outsider.id, calendar.id, poll.id, {
        votes: [{ optionId: poll.options[0]!.id, vote: 'yes' }],
      }),
    ).rejects.toMatchObject({ statusCode: 404 })
  })

  it('no se vota un plan cancelado, confirmado ni cerrado', async () => {
    const { owner, viewer, calendar } = await setup()
    const vote = (pollId: string, optionId: string, now?: Date) =>
      setVotes(db, viewer.id, calendar.id, pollId, { votes: [{ optionId, vote: 'yes' }] }, now)

    const cancelled = await createPoll(db, owner.id, calendar.id, planInput())
    await updatePoll(db, owner.id, calendar.id, cancelled.id, { status: 'cancelled' })
    await expect(vote(cancelled.id, cancelled.options[0]!.id)).rejects.toMatchObject({
      statusCode: 409,
      data: { code: 'poll_not_open' },
    })

    const confirmed = await createPoll(db, owner.id, calendar.id, planInput())
    await confirmPoll(db, owner.id, calendar.id, confirmed.id, confirmed.options[0]!.id)
    await expect(vote(confirmed.id, confirmed.options[0]!.id)).rejects.toMatchObject({
      statusCode: 409,
    })

    const closing = await createPoll(
      db,
      owner.id,
      calendar.id,
      planInput([1, 2], { closesAt: '2030-02-01T00:00:00Z' }),
    )
    await expect(
      vote(closing.id, closing.options[0]!.id, new Date('2030-02-02T00:00:00Z')),
    ).rejects.toMatchObject({
      statusCode: 409,
      data: { code: 'poll_closed' },
    })
    await expect(
      vote(closing.id, closing.options[0]!.id, new Date('2030-01-01T00:00:00Z')),
    ).resolves.toBeTruthy()
  })
})

describe('planes: confirmar', () => {
  it('crea el evento con asistentes según el voto, enlaza el plan y bloquea una segunda confirmación', async () => {
    const { owner, editor, viewer, calendar } = await setup()
    const poll = await createPoll(
      db,
      editor.id,
      calendar.id,
      planInput([1, 2], { description: 'En casa', location: 'Mi casa' }),
    )
    const [a, b] = poll.options.map((o) => o.id)
    await setVotes(db, owner.id, calendar.id, poll.id, {
      votes: [
        { optionId: a!, vote: 'no' },
        { optionId: b!, vote: 'yes' },
      ],
    })
    await setVotes(db, viewer.id, calendar.id, poll.id, {
      votes: [{ optionId: b!, vote: 'maybe' }],
    })
    await setVotes(db, editor.id, calendar.id, poll.id, {
      votes: [
        { optionId: a!, vote: 'yes' },
        { optionId: b!, vote: 'no' },
      ],
    })

    const confirmed = await confirmPoll(db, editor.id, calendar.id, poll.id, b!)
    expect(confirmed).toMatchObject({ status: 'confirmed', confirmedOptionId: b })
    expect(confirmed.eventId).toBeTruthy()

    const event = await getEvent(db, owner.id, calendar.id, confirmed.eventId!)
    expect(event).toMatchObject({
      title: 'Cena',
      location: 'Mi casa',
      description: 'En casa',
      timezone: 'Europe/Madrid',
    })
    expect(event.startsAt).toBe('2030-03-02T20:00:00.000Z')
    expect(event.endsAt).toBe('2030-03-02T22:00:00.000Z')
    expect(Object.fromEntries(event.attendees.map((x) => [x.userId, x.status]))).toEqual({
      [owner.id]: 'going',
      [viewer.id]: 'maybe',
    })

    await expect(confirmPoll(db, editor.id, calendar.id, poll.id, a!)).rejects.toMatchObject({
      statusCode: 409,
      data: { code: 'poll_not_open' },
    })
    expect(await db.select().from(events).where(eq(events.calendarId, calendar.id))).toHaveLength(1)
    expect(
      await db.select().from(eventAttendees).where(eq(eventAttendees.eventId, confirmed.eventId!)),
    ).toHaveLength(2)
  })

  it('interpreta la opción en la zona horaria del plan', async () => {
    const { owner, calendar } = await setup()
    const poll = await createPoll(
      db,
      owner.id,
      calendar.id,
      planInput([1, 2], { timezone: 'America/New_York' }),
    )
    const done = await confirmPoll(db, owner.id, calendar.id, poll.id, poll.options[0]!.id)
    const event = await getEvent(db, owner.id, calendar.id, done.eventId!)
    expect(event.timezone).toBe('America/New_York')
    expect(event.startsAt).toBe(poll.options[0]!.startsAt)
  })

  it('solo el creador o el propietario gestionan el plan; un lector nunca', async () => {
    const { owner, editor, viewer, calendar } = await setup()
    const second = await addMember(calendar.id, 'editor', 'editor2')
    const poll = await createPoll(db, editor.id, calendar.id, planInput())
    const optionId = poll.options[0]!.id

    await expect(confirmPoll(db, second.id, calendar.id, poll.id, optionId)).rejects.toMatchObject({
      statusCode: 403,
    })
    await expect(confirmPoll(db, viewer.id, calendar.id, poll.id, optionId)).rejects.toMatchObject({
      statusCode: 403,
    })
    await expect(
      updatePoll(db, second.id, calendar.id, poll.id, { title: 'Otro' }),
    ).rejects.toMatchObject({ statusCode: 403 })
    await expect(deletePoll(db, second.id, calendar.id, poll.id)).rejects.toMatchObject({
      statusCode: 403,
    })

    await expect(
      confirmPoll(db, owner.id, calendar.id, poll.id, '11111111-1111-4111-8111-111111111111'),
    ).rejects.toMatchObject({
      statusCode: 422,
      data: { code: 'poll_invalid_option' },
    })
    expect((await confirmPoll(db, owner.id, calendar.id, poll.id, optionId)).status).toBe(
      'confirmed',
    )
  })
})

describe('planes: editar, cancelar, borrar y actividad', () => {
  it('el creador edita y cancela; el plan cancelado ya no se edita; el propietario lo borra con sus votos', async () => {
    const { owner, editor, calendar } = await setup()
    const poll = await createPoll(db, editor.id, calendar.id, planInput())
    const edited = await updatePoll(db, editor.id, calendar.id, poll.id, {
      title: 'Cena nueva',
      description: 'x',
      location: null,
    })
    expect(edited).toMatchObject({ title: 'Cena nueva', description: 'x', location: null })

    const cancelled = await updatePoll(db, editor.id, calendar.id, poll.id, { status: 'cancelled' })
    expect(cancelled.status).toBe('cancelled')
    await expect(
      updatePoll(db, editor.id, calendar.id, poll.id, { title: 'Y' }),
    ).rejects.toMatchObject({ statusCode: 409 })

    await deletePoll(db, owner.id, calendar.id, poll.id)
    await expect(getPoll(db, owner.id, calendar.id, poll.id)).rejects.toMatchObject({
      statusCode: 404,
    })
  })

  it('registra la actividad de los planes', async () => {
    const { owner, viewer, calendar } = await setup()
    const poll = await createPoll(db, owner.id, calendar.id, planInput())
    await setVotes(db, viewer.id, calendar.id, poll.id, {
      votes: [{ optionId: poll.options[0]!.id, vote: 'yes' }],
    })
    await confirmPoll(db, owner.id, calendar.id, poll.id, poll.options[0]!.id)
    const { data } = await listActivity(db, owner.id, calendar.id)
    expect(
      data
        .filter((e) => e.entityType === 'poll')
        .map((e) => e.action)
        .reverse(),
    ).toEqual(['created', 'responded', 'confirmed'])
    expect(data.some((e) => e.entityType === 'event' && e.action === 'created')).toBe(true)
  })
})

import { and, asc, desc, eq, inArray } from 'drizzle-orm'
import { TZDate } from '@date-fns/tz'
import type { Db } from '../db'
import { calendarMembers, eventAttendees, pollOptions, polls, pollVotes, users } from '../db/schema'
import type { PollInput, PollUpdateInput, VotesInput } from '../../shared/schemas/poll'
import type { EventInput } from '../../shared/schemas/event'
import type { CalendarRole, PollDTO, PollVote } from '../../shared/types/api'
import { attendanceFromVote, bestOptionId, countVotes } from '../../shared/utils/polls'
import { logActivity } from './activity'
import { assertUuid, requireMembership } from './calendars'
import { httpError } from './errors'
import { createEvent } from './events'

type PollRow = typeof polls.$inferSelect

const pad = (value: number) => String(value).padStart(2, '0')

/** Hora de pared del instante en `timezone`, en el formato que espera el servicio de eventos. */
function wallTime(instant: Date, timezone: string) {
  const d = new TZDate(instant.getTime(), timezone)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

async function buildDTOs(
  db: Db,
  calendarId: string,
  userId: string,
  rows: PollRow[],
): Promise<PollDTO[]> {
  if (rows.length === 0) return []
  const pollIds = rows.map((row) => row.id)
  const [members, options, creators] = await Promise.all([
    db
      .select({ userId: calendarMembers.userId, name: users.name })
      .from(calendarMembers)
      .innerJoin(users, eq(users.id, calendarMembers.userId))
      .where(eq(calendarMembers.calendarId, calendarId))
      .orderBy(asc(users.name), asc(users.id)),
    db
      .select()
      .from(pollOptions)
      .where(inArray(pollOptions.pollId, pollIds))
      .orderBy(asc(pollOptions.startsAt), asc(pollOptions.id)),
    db
      .select({ id: users.id, name: users.name })
      .from(users)
      .where(
        inArray(
          users.id,
          rows.map((row) => row.createdBy),
        ),
      ),
  ])
  const votes = options.length
    ? await db
        .select()
        .from(pollVotes)
        .where(
          inArray(
            pollVotes.optionId,
            options.map((option) => option.id),
          ),
        )
    : []
  const memberNames = new Map(members.map((member) => [member.userId, member.name]))
  const creatorNames = new Map(creators.map((creator) => [creator.id, creator.name]))

  return rows.map((row) => {
    const pollOptionsDto = options
      .filter((option) => option.pollId === row.id)
      .map((option) => {
        const optionVotes = votes
          .filter((vote) => vote.optionId === option.id && memberNames.has(vote.userId))
          .map((vote) => ({
            userId: vote.userId,
            name: memberNames.get(vote.userId)!,
            vote: vote.vote,
          }))
        return {
          id: option.id,
          startsAt: option.startsAt.toISOString(),
          endsAt: option.endsAt.toISOString(),
          timezone: option.timezone,
          counts: countVotes(optionVotes.map((vote) => vote.vote)),
          votes: optionVotes,
        }
      })
    const voted = new Set(
      pollOptionsDto.flatMap((option) => option.votes.map((vote) => vote.userId)),
    )
    const myVotes: Record<string, PollVote> = {}
    for (const option of pollOptionsDto) {
      const mine = option.votes.find((vote) => vote.userId === userId)
      if (mine) myVotes[option.id] = mine.vote
    }
    return {
      id: row.id,
      calendarId: row.calendarId,
      title: row.title,
      description: row.description,
      location: row.location,
      status: row.status,
      createdBy: { id: row.createdBy, name: creatorNames.get(row.createdBy) ?? '' },
      createdAt: row.createdAt.toISOString(),
      closesAt: row.closesAt?.toISOString() ?? null,
      confirmedOptionId: row.confirmedOptionId,
      eventId: row.eventId,
      options: pollOptionsDto,
      myVotes,
      bestOptionId: bestOptionId(pollOptionsDto),
      missing: members.filter((member) => !voted.has(member.userId)),
    }
  })
}

async function loadRow(db: Db, calendarId: string, pollId: string) {
  assertUuid(pollId, 'poll_not_found')
  const [row] = await db
    .select()
    .from(polls)
    .where(and(eq(polls.id, pollId), eq(polls.calendarId, calendarId)))
  if (!row) throw httpError(404, 'poll_not_found', 'Poll not found')
  return row
}

async function loadPoll(db: Db, userId: string, calendarId: string, pollId: string) {
  const [dto] = await buildDTOs(db, calendarId, userId, [await loadRow(db, calendarId, pollId)])
  return dto!
}

/** Editor o superior, y además el creador del plan o el propietario del calendario. */
function assertManageable(row: PollRow, userId: string, role: CalendarRole) {
  if (role === 'viewer' || (role !== 'owner' && row.createdBy !== userId)) {
    throw httpError(403, 'forbidden', 'Insufficient permissions')
  }
}

export async function listPolls(db: Db, userId: string, calendarId: string): Promise<PollDTO[]> {
  await requireMembership(db, userId, calendarId)
  const rows = await db
    .select()
    .from(polls)
    .where(eq(polls.calendarId, calendarId))
    .orderBy(desc(polls.createdAt), desc(polls.id))
  return buildDTOs(db, calendarId, userId, rows)
}

export async function getPoll(db: Db, userId: string, calendarId: string, pollId: string) {
  await requireMembership(db, userId, calendarId)
  return loadPoll(db, userId, calendarId, pollId)
}

export async function createPoll(db: Db, userId: string, calendarId: string, input: PollInput) {
  await requireMembership(db, userId, calendarId, 'editor')
  const created = await db.transaction(async (tx) => {
    const [poll] = await tx
      .insert(polls)
      .values({
        calendarId,
        createdBy: userId,
        title: input.title,
        description: input.description,
        location: input.location,
        closesAt: input.closesAt ? new Date(input.closesAt) : null,
      })
      .returning({ id: polls.id })
    await tx.insert(pollOptions).values(
      input.options.map((option) => ({
        pollId: poll!.id,
        startsAt: new Date(option.startsAt),
        endsAt: new Date(option.endsAt),
        timezone: input.timezone,
      })),
    )
    return poll!
  })
  await logActivity(db, {
    calendarId,
    actorId: userId,
    entityType: 'poll',
    entityId: created.id,
    action: 'created',
    metadata: { title: input.title },
  })
  return loadPoll(db, userId, calendarId, created.id)
}

export async function updatePoll(
  db: Db,
  userId: string,
  calendarId: string,
  pollId: string,
  input: PollUpdateInput,
) {
  const { role } = await requireMembership(db, userId, calendarId)
  const row = await loadRow(db, calendarId, pollId)
  assertManageable(row, userId, role)
  if (row.status !== 'open') throw httpError(409, 'poll_not_open', 'Poll is not open')

  const cancelling = input.status === 'cancelled'
  await db
    .update(polls)
    .set({
      ...(input.title !== undefined && { title: input.title }),
      ...(input.description !== undefined && { description: input.description }),
      ...(input.location !== undefined && { location: input.location }),
      ...(input.closesAt !== undefined && {
        closesAt: input.closesAt ? new Date(input.closesAt) : null,
      }),
      ...(cancelling && { status: 'cancelled' as const }),
    })
    .where(eq(polls.id, pollId))
  await logActivity(db, {
    calendarId,
    actorId: userId,
    entityType: 'poll',
    entityId: pollId,
    action: cancelling ? 'cancelled' : 'updated',
    metadata: { title: input.title ?? row.title },
  })
  return loadPoll(db, userId, calendarId, pollId)
}

export async function deletePoll(db: Db, userId: string, calendarId: string, pollId: string) {
  const { role } = await requireMembership(db, userId, calendarId)
  const row = await loadRow(db, calendarId, pollId)
  assertManageable(row, userId, role)
  await db.delete(polls).where(eq(polls.id, pollId))
  await logActivity(db, {
    calendarId,
    actorId: userId,
    entityType: 'poll',
    entityId: pollId,
    action: 'deleted',
    metadata: { title: row.title },
  })
}

/** Cualquier miembro, también un lector, vota solo por sí mismo; el voto anterior de la opción se sustituye. */
export async function setVotes(
  db: Db,
  userId: string,
  calendarId: string,
  pollId: string,
  input: VotesInput,
  now: Date = new Date(),
) {
  await requireMembership(db, userId, calendarId)
  const row = await loadRow(db, calendarId, pollId)
  if (row.status !== 'open') throw httpError(409, 'poll_not_open', 'Poll is not open')
  if (row.closesAt && row.closesAt <= now) throw httpError(409, 'poll_closed', 'Voting is closed')

  const chosen = new Map(input.votes.map(({ optionId, vote }) => [optionId, vote]))
  const options = await db
    .select({ id: pollOptions.id })
    .from(pollOptions)
    .where(eq(pollOptions.pollId, pollId))
  const valid = new Set(options.map((option) => option.id))
  if ([...chosen.keys()].some((optionId) => !valid.has(optionId))) {
    throw httpError(422, 'poll_invalid_option', 'Option does not belong to this poll')
  }

  await db.transaction(async (tx) => {
    for (const [optionId, vote] of chosen) {
      await tx
        .insert(pollVotes)
        .values({ optionId, userId, vote })
        .onConflictDoUpdate({
          target: [pollVotes.optionId, pollVotes.userId],
          set: { vote, votedAt: now },
        })
    }
  })
  await logActivity(db, {
    calendarId,
    actorId: userId,
    entityType: 'poll',
    entityId: pollId,
    action: 'responded',
    metadata: { title: row.title },
  })
  return loadPoll(db, userId, calendarId, pollId)
}

/** Crea el evento con la opción elegida y marca el plan como confirmado; solo se puede una vez. */
export async function confirmPoll(
  db: Db,
  userId: string,
  calendarId: string,
  pollId: string,
  optionId: string,
) {
  const { role } = await requireMembership(db, userId, calendarId)
  const row = await loadRow(db, calendarId, pollId)
  assertManageable(row, userId, role)
  if (row.status !== 'open') throw httpError(409, 'poll_not_open', 'Poll is not open')

  const [option] = await db
    .select()
    .from(pollOptions)
    .where(and(eq(pollOptions.id, optionId), eq(pollOptions.pollId, pollId)))
  if (!option) throw httpError(422, 'poll_invalid_option', 'Option does not belong to this poll')

  // La reserva atómica evita que dos confirmaciones simultáneas creen dos eventos.
  const claimed = await db
    .update(polls)
    .set({ status: 'confirmed', confirmedOptionId: option.id })
    .where(and(eq(polls.id, pollId), eq(polls.status, 'open')))
    .returning({ id: polls.id })
  if (claimed.length === 0) throw httpError(409, 'poll_not_open', 'Poll is not open')

  try {
    const input: EventInput = {
      title: row.title,
      description: row.description ?? undefined,
      location: row.location ?? undefined,
      allDay: false,
      start: wallTime(option.startsAt, option.timezone),
      end: wallTime(option.endsAt, option.timezone),
      timezone: option.timezone,
      color: null,
      category: 'other',
      private: false,
      recurrence: null,
    }
    const created = await createEvent(db, userId, calendarId, input)
    const voters = await db
      .select({ userId: pollVotes.userId, vote: pollVotes.vote })
      .from(pollVotes)
      .innerJoin(
        calendarMembers,
        and(
          eq(calendarMembers.userId, pollVotes.userId),
          eq(calendarMembers.calendarId, calendarId),
        ),
      )
      .where(eq(pollVotes.optionId, option.id))
    const attendees = voters.flatMap((voter) => {
      const status = attendanceFromVote(voter.vote)
      return status ? [{ eventId: created.id, userId: voter.userId, status }] : []
    })
    if (attendees.length) await db.insert(eventAttendees).values(attendees)
    await db.update(polls).set({ eventId: created.id }).where(eq(polls.id, pollId))
  } catch (error) {
    await db
      .update(polls)
      .set({ status: 'open', confirmedOptionId: null })
      .where(eq(polls.id, pollId))
    throw error
  }
  await logActivity(db, {
    calendarId,
    actorId: userId,
    entityType: 'poll',
    entityId: pollId,
    action: 'confirmed',
    metadata: { title: row.title, from: option.startsAt.toISOString() },
  })
  return loadPoll(db, userId, calendarId, pollId)
}

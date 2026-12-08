import { and, eq, gt, gte, inArray, isNotNull, isNull, lt, or } from 'drizzle-orm'
import type { Db } from '../db'
import { calendarMembers, eventAttendees, events, users } from '../db/schema'
import { DEFAULT_EVENT_COLOR, MAX_RANGE_DAYS } from '../../shared/constants'
import type { EventInput } from '../../shared/schemas/event'
import type { AttendanceStatus, EventDTO, RecurrenceScope } from '../../shared/types/api'
import { resolveEventTimes } from '../../shared/utils/event-time'
import { isHiddenFrom, redactEvent } from '../../shared/utils/event-privacy'
import {
  countBefore,
  expandSeries,
  isOccurrence,
  previousDay,
  shiftSeriesStart,
  wallDate,
  type Occurrence,
  type SeriesBase,
} from '../../shared/utils/recurrence'
import { logActivity } from './activity'
import { assertUuid, requireMembership } from './calendars'
import { httpError } from './errors'

const DAY_MS = 86_400_000
/** Separa el id de la serie del inicio original en las ocurrencias virtuales: `<uuid>@<ISO>`. */
const OCCURRENCE_SEPARATOR = '@'

const eventColumns = {
  id: events.id,
  calendarId: events.calendarId,
  title: events.title,
  description: events.description,
  location: events.location,
  allDay: events.allDay,
  startsAt: events.startsAt,
  endsAt: events.endsAt,
  timezone: events.timezone,
  color: events.color,
  category: events.category,
  recurrence: events.recurrence,
  seriesId: events.seriesId,
  originalStart: events.originalStart,
  cancelled: events.cancelled,
  private: events.private,
  creatorId: events.createdBy,
  creatorName: users.name,
  memberColor: calendarMembers.color,
}

type EventRow = Awaited<ReturnType<ReturnType<typeof selectEvents>['where']>>[number]
interface Item {
  row: EventRow
  occurrence?: Occurrence
}

function selectEvents(db: Db) {
  return db
    .select(eventColumns)
    .from(events)
    .innerJoin(users, eq(users.id, events.createdBy))
    .leftJoin(
      calendarMembers,
      and(
        eq(calendarMembers.calendarId, events.calendarId),
        eq(calendarMembers.userId, events.createdBy),
      ),
    )
}

function toSeries(row: EventRow): SeriesBase {
  return {
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    allDay: row.allDay,
    timezone: row.timezone,
    recurrence: row.recurrence!,
  }
}

async function toDTOs(db: Db, items: Item[], userId: string): Promise<EventDTO[]> {
  if (items.length === 0) return []
  const attendeeRows = await db
    .select({
      eventId: eventAttendees.eventId,
      userId: eventAttendees.userId,
      name: users.name,
      status: eventAttendees.status,
    })
    .from(eventAttendees)
    .innerJoin(users, eq(users.id, eventAttendees.userId))
    .where(inArray(eventAttendees.eventId, [...new Set(items.map(({ row }) => row.id))]))
  return items.map(({ row, occurrence }) => {
    const attendees = attendeeRows
      .filter((a) => a.eventId === row.id)
      .map(({ userId: id, name, status }) => ({ userId: id, name, status }))
    const startsAt = occurrence?.startsAt ?? row.startsAt
    const endsAt = occurrence?.endsAt ?? row.endsAt
    return redactEvent(
      {
        id: occurrence ? `${row.id}${OCCURRENCE_SEPARATOR}${startsAt.toISOString()}` : row.id,
        calendarId: row.calendarId,
        title: row.title,
        description: row.description,
        location: row.location,
        allDay: row.allDay,
        startsAt: startsAt.toISOString(),
        endsAt: endsAt.toISOString(),
        timezone: row.timezone,
        category: row.category,
        color: row.color ?? row.memberColor ?? DEFAULT_EVENT_COLOR,
        customColor: row.color,
        memberColor: row.memberColor ?? DEFAULT_EVENT_COLOR,
        createdBy: { id: row.creatorId, name: row.creatorName },
        attendees,
        myStatus: attendees.find((a) => a.userId === userId)?.status ?? null,
        recurrence: row.recurrence,
        seriesId: row.recurrence ? row.id : row.seriesId,
        occurrenceStart: occurrence
          ? startsAt.toISOString()
          : (row.originalStart?.toISOString() ?? null),
        private: row.private,
        masked: false,
      },
      userId,
    )
  })
}

export function parseRange(from: unknown, to: unknown) {
  const start = new Date(String(from))
  const end = new Date(String(to))
  const valid =
    !Number.isNaN(start.getTime()) &&
    !Number.isNaN(end.getTime()) &&
    end > start &&
    end.getTime() - start.getTime() <= MAX_RANGE_DAYS * DAY_MS
  if (!valid) throw httpError(422, 'invalid_range', 'Invalid date range')
  return { from: start, to: end }
}

/** Eventos (con las ocurrencias de series ya expandidas) que se solapan con el rango, sin redactar. */
async function collectItems(
  db: Db,
  calendarId: string,
  range: { from: Date; to: Date; memberId?: string },
): Promise<Item[]> {
  const inCalendar = eq(events.calendarId, calendarId)
  const byMember = range.memberId ? eq(events.createdBy, range.memberId) : undefined
  const overlaps = and(lt(events.startsAt, range.to), gt(events.endsAt, range.from))

  const [plain, masters, exceptions] = await Promise.all([
    selectEvents(db).where(
      and(inCalendar, isNull(events.recurrence), isNull(events.seriesId), overlaps, byMember),
    ),
    selectEvents(db).where(
      and(inCalendar, isNotNull(events.recurrence), lt(events.startsAt, range.to), byMember),
    ),
    // Las excepciones se cargan sin filtrar por miembro: también ocultan ocurrencias de la serie.
    selectEvents(db).where(
      and(
        inCalendar,
        isNotNull(events.seriesId),
        or(
          overlaps,
          and(
            gte(events.originalStart, new Date(range.from.getTime() - 2 * DAY_MS)),
            lt(events.originalStart, new Date(range.to.getTime() + 2 * DAY_MS)),
          ),
        ),
      ),
    ),
  ])

  const replaced = new Set(
    exceptions.map((row) => `${row.seriesId}${row.originalStart!.getTime()}`),
  )
  const items: Item[] = plain.map((row) => ({ row }))
  for (const row of masters) {
    for (const occurrence of expandSeries(toSeries(row), range.from, range.to)) {
      if (!replaced.has(`${row.id}${occurrence.startsAt.getTime()}`))
        items.push({ row, occurrence })
    }
  }
  for (const row of exceptions) {
    const visible =
      !row.cancelled &&
      row.startsAt < range.to &&
      row.endsAt > range.from &&
      (!range.memberId || row.creatorId === range.memberId)
    if (visible) items.push({ row })
  }
  return items
}

export async function listEvents(
  db: Db,
  userId: string,
  calendarId: string,
  range: { from: Date; to: Date; memberId?: string },
): Promise<EventDTO[]> {
  await requireMembership(db, userId, calendarId)
  if (range.memberId) assertUuid(range.memberId, 'member_not_found')
  const items = await collectItems(db, calendarId, range)
  // Filtrar por otro miembro revelaría quién creó cada bloque "Ocupado/a": se omiten sus privados.
  const shown =
    range.memberId && range.memberId !== userId ? items.filter(({ row }) => !row.private) : items
  shown.sort((a, b) => {
    const diff =
      (a.occurrence?.startsAt ?? a.row.startsAt).getTime() -
      (b.occurrence?.startsAt ?? b.row.startsAt).getTime()
    return diff || a.row.id.localeCompare(b.row.id)
  })
  return toDTOs(db, shown, userId)
}

export interface BusyEventRow {
  startsAt: Date
  endsAt: Date
  allDay: boolean
  /** Quienes ocupan ese horario: el creador y los asistentes, salvo quien rechazó. */
  userIds: string[]
}

/**
 * Solo horarios y personas ocupadas, sin título ni contenido; incluye los privados de otros
 * miembros porque su horario cuenta para la disponibilidad. Uso interno de servidor.
 */
export async function listBusyEvents(
  db: Db,
  calendarId: string,
  range: { from: Date; to: Date },
): Promise<BusyEventRow[]> {
  const items = await collectItems(db, calendarId, range)
  if (items.length === 0) return []
  const attendeeRows = await db
    .select({
      eventId: eventAttendees.eventId,
      userId: eventAttendees.userId,
      status: eventAttendees.status,
    })
    .from(eventAttendees)
    .where(inArray(eventAttendees.eventId, [...new Set(items.map(({ row }) => row.id))]))
  return items.map(({ row, occurrence }) => {
    const responses = attendeeRows.filter((a) => a.eventId === row.id)
    const declined = new Set(responses.filter((a) => a.status === 'not_going').map((a) => a.userId))
    const attending = [row.creatorId, ...responses.map((a) => a.userId)].filter(
      (id) => !declined.has(id),
    )
    return {
      startsAt: occurrence?.startsAt ?? row.startsAt,
      endsAt: occurrence?.endsAt ?? row.endsAt,
      allDay: row.allDay,
      userIds: [...new Set(attending)],
    }
  })
}

interface Ref {
  id: string
  occurrence?: Date
}

function parseRef(value: string): Ref {
  const [id = '', iso, ...extra] = value.split(OCCURRENCE_SEPARATOR)
  assertUuid(id, 'event_not_found')
  if (extra.length) throw httpError(404, 'event_not_found', 'Event not found')
  if (iso === undefined) return { id }
  const occurrence = new Date(iso)
  if (Number.isNaN(occurrence.getTime())) throw httpError(404, 'event_not_found', 'Event not found')
  return { id, occurrence }
}

async function loadRow(db: Db, calendarId: string, id: string) {
  const [row] = await selectEvents(db).where(
    and(eq(events.id, id), eq(events.calendarId, calendarId)),
  )
  if (!row) throw httpError(404, 'event_not_found', 'Event not found')
  return row
}

/** Resuelve la referencia a una fila y, si es de una serie, a la ocurrencia concreta. */
async function resolve(db: Db, calendarId: string, value: string) {
  const ref = parseRef(value)
  const row = await loadRow(db, calendarId, ref.id)
  if (!row.recurrence) {
    if (ref.occurrence) throw httpError(404, 'event_not_found', 'Event not found')
    return { row, occurrence: undefined }
  }
  const start = ref.occurrence ?? row.startsAt
  if (!isOccurrence(toSeries(row), start)) {
    throw httpError(422, 'invalid_occurrence', 'Not an occurrence of the series')
  }
  const duration = row.endsAt.getTime() - row.startsAt.getTime()
  return { row, occurrence: { startsAt: start, endsAt: new Date(start.getTime() + duration) } }
}

async function loadEvent(db: Db, userId: string, calendarId: string, value: string) {
  const { row, occurrence } = await resolve(db, calendarId, value)
  const [dto] = await toDTOs(db, [{ row, occurrence }], userId)
  return dto!
}

export async function getEvent(db: Db, userId: string, calendarId: string, eventId: string) {
  await requireMembership(db, userId, calendarId)
  return loadEvent(db, userId, calendarId, eventId)
}

/** Editar, borrar o responder a un evento privado ajeno se rechaza sin revelar su contenido. */
function assertManageable(row: EventRow, userId: string) {
  if (isHiddenFrom({ private: row.private, createdBy: { id: row.creatorId } }, userId)) {
    throw httpError(403, 'event_private', 'Private event')
  }
}

function toValues(input: EventInput) {
  const { startsAt, endsAt } = resolveEventTimes(input)
  return {
    title: input.title,
    description: input.description ?? null,
    location: input.location ?? null,
    allDay: input.allDay,
    startsAt,
    endsAt,
    timezone: input.timezone,
    color: input.color,
    category: input.category,
    recurrence: input.recurrence,
    private: input.private,
  }
}

interface Span {
  startsAt: Date
  endsAt: Date
}

/** Un cambio de fecha u hora se registra como "movido", con el inicio anterior y el nuevo. */
function logEventUpdate(
  db: Db,
  userId: string,
  calendarId: string,
  entityId: string,
  event: { title: string; private: boolean; scope?: RecurrenceScope },
  before: Span,
  after: Span,
) {
  const moved =
    before.startsAt.getTime() !== after.startsAt.getTime() ||
    before.endsAt.getTime() !== after.endsAt.getTime()
  return logActivity(db, {
    calendarId,
    actorId: userId,
    entityType: 'event',
    entityId,
    action: moved ? 'moved' : 'updated',
    metadata: {
      title: event.title,
      private: event.private,
      scope: event.scope,
      ...(moved && { from: before.startsAt.toISOString(), to: after.startsAt.toISOString() }),
    },
  })
}

export async function createEvent(db: Db, userId: string, calendarId: string, input: EventInput) {
  await requireMembership(db, userId, calendarId, 'editor')
  const [created] = await db
    .insert(events)
    .values({ ...toValues(input), calendarId, createdBy: userId })
    .returning({ id: events.id })
  await logActivity(db, {
    calendarId,
    actorId: userId,
    entityType: 'event',
    entityId: created!.id,
    action: 'created',
    metadata: { title: input.title, private: input.private },
  })
  return loadEvent(db, userId, calendarId, created!.id)
}

/** Termina la serie el día anterior a `occurrence` y descarta las excepciones posteriores. */
async function truncateSeries(db: Db, row: EventRow, occurrence: Date) {
  await db
    .update(events)
    .set({
      recurrence: {
        ...row.recurrence!,
        count: undefined,
        until: previousDay(wallDate(occurrence, row)),
      },
      updatedAt: new Date(),
    })
    .where(eq(events.id, row.id))
  await db
    .delete(events)
    .where(and(eq(events.seriesId, row.id), gte(events.originalStart, occurrence)))
}

async function upsertException(
  db: Db,
  row: EventRow,
  occurrence: Date,
  values: Partial<typeof events.$inferInsert>,
) {
  const [existing] = await db
    .select({ id: events.id })
    .from(events)
    .where(and(eq(events.seriesId, row.id), eq(events.originalStart, occurrence)))
  if (existing) {
    await db
      .update(events)
      .set({ ...values, updatedAt: new Date() })
      .where(eq(events.id, existing.id))
    return existing.id
  }
  const duration = row.endsAt.getTime() - row.startsAt.getTime()
  const [created] = await db
    .insert(events)
    .values({
      title: row.title,
      description: row.description,
      location: row.location,
      allDay: row.allDay,
      startsAt: occurrence,
      endsAt: new Date(occurrence.getTime() + duration),
      timezone: row.timezone,
      color: row.color,
      category: row.category,
      private: row.private,
      ...values,
      calendarId: row.calendarId,
      createdBy: row.creatorId,
      seriesId: row.id,
      originalStart: occurrence,
    })
    .returning({ id: events.id })
  return created!.id
}

export async function updateEvent(
  db: Db,
  userId: string,
  calendarId: string,
  eventId: string,
  input: EventInput,
  scope: RecurrenceScope = 'all',
) {
  await requireMembership(db, userId, calendarId, 'editor')
  const { row, occurrence } = await resolve(db, calendarId, eventId)
  assertManageable(row, userId)
  // Solo el creador cambia la privacidad; las excepciones heredan siempre la de su serie.
  const requested = row.creatorId === userId ? input.private : row.private
  const values = { ...toValues(input), private: requested }

  if (row.seriesId) {
    await db
      .update(events)
      .set({ ...values, private: row.private, recurrence: null, updatedAt: new Date() })
      .where(eq(events.id, row.id))
    await logEventUpdate(
      db,
      userId,
      calendarId,
      row.id,
      { title: values.title, private: row.private },
      row,
      values,
    )
    return loadEvent(db, userId, calendarId, row.id)
  }
  if (!occurrence) {
    await db
      .update(events)
      .set({ ...values, updatedAt: new Date() })
      .where(eq(events.id, row.id))
    await logEventUpdate(
      db,
      userId,
      calendarId,
      row.id,
      { title: values.title, private: values.private },
      row,
      values,
    )
    return loadEvent(db, userId, calendarId, row.id)
  }
  const recurring = { title: values.title, private: row.private, scope }

  if (scope === 'single') {
    const id = await upsertException(db, row, occurrence.startsAt, {
      ...values,
      private: row.private,
      recurrence: null,
      cancelled: false,
    })
    await logEventUpdate(db, userId, calendarId, row.id, recurring, occurrence, values)
    return loadEvent(db, userId, calendarId, id)
  }

  const isFirst = occurrence.startsAt.getTime() === row.startsAt.getTime()
  if (scope === 'following' && !isFirst) {
    const before = row.recurrence!.count ? countBefore(toSeries(row), occurrence.startsAt) : 0
    await truncateSeries(db, row, occurrence.startsAt)
    const recurrence = input.recurrence
    const unchangedCount =
      recurrence?.count !== undefined && recurrence.count === row.recurrence!.count
    const [created] = await db
      .insert(events)
      .values({
        ...values,
        recurrence:
          recurrence && unchangedCount
            ? { ...recurrence, count: recurrence.count! - before }
            : recurrence,
        calendarId,
        createdBy: row.creatorId,
      })
      .returning({ id: events.id })
    await logEventUpdate(db, userId, calendarId, row.id, recurring, occurrence, values)
    return loadEvent(db, userId, calendarId, created!.id)
  }

  // Toda la serie: la hora se desplaza lo mismo que se movió la ocurrencia editada.
  const sameKind = values.allDay === row.allDay
  const startsAt = sameKind
    ? shiftSeriesStart(row, occurrence.startsAt, values.startsAt)
    : values.startsAt
  const endsAt = new Date(
    startsAt.getTime() + (values.endsAt.getTime() - values.startsAt.getTime()),
  )
  const ruleChanged = JSON.stringify(values.recurrence) !== JSON.stringify(row.recurrence)
  await db
    .update(events)
    .set({ ...values, startsAt, endsAt, updatedAt: new Date() })
    .where(eq(events.id, row.id))
  if (ruleChanged || !sameKind || startsAt.getTime() !== row.startsAt.getTime()) {
    await db.delete(events).where(eq(events.seriesId, row.id))
  } else if (values.private !== row.private) {
    await db.update(events).set({ private: values.private }).where(eq(events.seriesId, row.id))
  }
  await logEventUpdate(
    db,
    userId,
    calendarId,
    row.id,
    { title: values.title, private: values.private, scope },
    row,
    { startsAt, endsAt },
  )
  return loadEvent(
    db,
    userId,
    calendarId,
    values.recurrence ? `${row.id}@${startsAt.toISOString()}` : row.id,
  )
}

export async function deleteEvent(
  db: Db,
  userId: string,
  calendarId: string,
  eventId: string,
  scope: RecurrenceScope = 'all',
) {
  await requireMembership(db, userId, calendarId, 'editor')
  const { row, occurrence } = await resolve(db, calendarId, eventId)
  assertManageable(row, userId)
  await removeEvent(db, row, occurrence, scope)
  await logActivity(db, {
    calendarId,
    actorId: userId,
    entityType: 'event',
    entityId: row.id,
    action: 'deleted',
    metadata: { title: row.title, private: row.private, scope: occurrence ? scope : undefined },
  })
}

async function removeEvent(
  db: Db,
  row: EventRow,
  occurrence: { startsAt: Date } | undefined,
  scope: RecurrenceScope,
) {
  if (row.seriesId) {
    // Se conserva la excepción como cancelada para que la ocurrencia no reaparezca.
    await db
      .update(events)
      .set({ cancelled: true, updatedAt: new Date() })
      .where(eq(events.id, row.id))
    return
  }
  if (!occurrence || scope === 'all') {
    await db.delete(events).where(eq(events.id, row.id))
    return
  }
  if (scope === 'single') {
    await upsertException(db, row, occurrence.startsAt, { cancelled: true })
    return
  }
  if (occurrence.startsAt.getTime() === row.startsAt.getTime()) {
    await db.delete(events).where(eq(events.id, row.id))
    return
  }
  await truncateSeries(db, row, occurrence.startsAt)
}

/** Cualquier miembro (también lectores) puede responder por sí mismo. La respuesta vale para toda la serie. */
export async function setAttendance(
  db: Db,
  userId: string,
  calendarId: string,
  eventId: string,
  status: AttendanceStatus,
) {
  await requireMembership(db, userId, calendarId)
  const { row } = await resolve(db, calendarId, eventId)
  assertManageable(row, userId)
  await db
    .insert(eventAttendees)
    .values({ eventId: row.id, userId, status })
    .onConflictDoUpdate({
      target: [eventAttendees.eventId, eventAttendees.userId],
      set: { status, respondedAt: new Date() },
    })
  await logActivity(db, {
    calendarId,
    actorId: userId,
    entityType: 'event',
    entityId: row.id,
    action: 'responded',
    metadata: { title: row.title, private: row.private, status },
  })
  return loadEvent(db, userId, calendarId, eventId)
}

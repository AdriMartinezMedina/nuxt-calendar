import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  gte,
  ilike,
  inArray,
  isNotNull,
  isNull,
  lt,
  or,
  sql,
  type SQL,
} from 'drizzle-orm'
import type { Db } from '../db'
import { calendarMembers, calendars, events, invitations, polls, users } from '../db/schema'
import { ADMIN_CALENDAR_EVENTS_LIMIT, DEFAULT_EVENT_COLOR } from '../../shared/constants'
import type { AdminEventsQuery } from '../../shared/schemas/admin'
import type {
  AdminCalendarDetailDTO,
  AdminCalendarDTO,
  AdminEventDTO,
  AdminEventsPageDTO,
  AdminMemberDTO,
  AdminStatsDTO,
  AdminUserDTO,
  UserRole,
} from '../../shared/types/api'
import { isAdminUser } from '../../shared/utils/admin'
import { assertUuid } from './calendars'
import { httpError } from './errors'

const DAY_MS = 24 * 60 * 60 * 1000

/** Comprueba el rol contra la base de datos (no contra la sesión). Un no admin recibe 404. */
export async function requireAdminUser(db: Db, userId: string, adminEmails: readonly string[]) {
  const user = await db.query.users.findFirst({ where: eq(users.id, userId) })
  if (!user || !isAdminUser(user, adminEmails)) throw httpError(404, 'not_found', 'Not found')
  return user
}

export async function getAdminStats(db: Db, now = new Date()): Promise<AdminStatsDTO> {
  const weekAgo = new Date(now.getTime() - 7 * DAY_MS)
  const weekAhead = new Date(now.getTime() + 7 * DAY_MS)
  const baseEvent = and(isNull(events.seriesId), eq(events.cancelled, false))
  const [[u], [c], [m], [e], [up], [p]] = await Promise.all([
    db
      .select({
        total: count(),
        admins: sql<number>`count(*) filter (where ${users.role} = 'admin')::int`,
        recent: sql<number>`count(*) filter (where ${users.createdAt} >= ${weekAgo.toISOString()})::int`,
      })
      .from(users),
    db.select({ total: count() }).from(calendars),
    db.select({ total: count() }).from(calendarMembers),
    db.select({ total: count() }).from(events).where(baseEvent),
    db
      .select({ total: count() })
      .from(events)
      .where(and(baseEvent, gte(events.startsAt, now), lt(events.startsAt, weekAhead))),
    db.select({ total: count() }).from(polls).where(eq(polls.status, 'open')),
  ])
  return {
    users: u!.total,
    admins: u!.admins,
    newUsers: u!.recent,
    calendars: c!.total,
    memberships: m!.total,
    events: e!.total,
    upcomingEvents: up!.total,
    openPolls: p!.total,
  }
}

export async function listAdminUsers(
  db: Db,
  adminEmails: readonly string[],
): Promise<AdminUserDTO[]> {
  const rows = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      passwordHash: users.passwordHash,
      googleId: users.googleId,
      appleId: users.appleId,
      createdAt: users.createdAt,
      calendarCount: sql<number>`(select count(*)::int from calendar_members m where m.user_id = "users"."id")`,
      eventCount: sql<number>`(select count(*)::int from events e where e.created_by = "users"."id" and e.series_id is null and not e.cancelled)`,
    })
    .from(users)
    .orderBy(desc(users.createdAt), asc(users.email))
  return rows.map((row) => {
    const adminByConfig = adminEmails.includes(row.email.toLowerCase())
    return {
      id: row.id,
      name: row.name,
      email: row.email,
      role: row.role,
      adminByConfig,
      isAdmin: row.role === 'admin' || adminByConfig,
      providers: {
        password: Boolean(row.passwordHash),
        google: Boolean(row.googleId),
        apple: Boolean(row.appleId),
      },
      calendarCount: row.calendarCount,
      eventCount: row.eventCount,
      createdAt: row.createdAt.toISOString(),
    }
  })
}

/** Cambia el rol global. Un admin no puede quitarse el rol a sí mismo (se quedaría fuera). */
export async function setUserRole(
  db: Db,
  actorId: string,
  targetId: string,
  role: UserRole,
  adminEmails: readonly string[],
): Promise<AdminUserDTO> {
  assertUuid(targetId, 'user_not_found')
  const target = await db.query.users.findFirst({ where: eq(users.id, targetId) })
  if (!target) throw httpError(404, 'user_not_found', 'User not found')
  if (role === 'user' && target.id === actorId) {
    throw httpError(409, 'admin_self_demotion', 'Cannot remove your own admin role')
  }
  if (role === 'user' && adminEmails.includes(target.email.toLowerCase())) {
    throw httpError(409, 'admin_by_config', 'Admin set by configuration')
  }
  await db.update(users).set({ role }).where(eq(users.id, targetId))
  const list = await listAdminUsers(db, adminEmails)
  return list.find((user) => user.id === targetId)!
}

async function membersByCalendar(db: Db, calendarIds: string[]) {
  const byCalendar = new Map<string, AdminMemberDTO[]>()
  if (calendarIds.length === 0) return byCalendar
  const rows = await db
    .select({
      calendarId: calendarMembers.calendarId,
      userId: calendarMembers.userId,
      role: calendarMembers.role,
      color: calendarMembers.color,
      joinedAt: calendarMembers.joinedAt,
      name: users.name,
      email: users.email,
    })
    .from(calendarMembers)
    .innerJoin(users, eq(users.id, calendarMembers.userId))
    .where(inArray(calendarMembers.calendarId, calendarIds))
    .orderBy(
      sql`case ${calendarMembers.role} when 'owner' then 0 when 'editor' then 1 else 2 end`,
      asc(calendarMembers.joinedAt),
    )
  for (const row of rows) {
    const list = byCalendar.get(row.calendarId) ?? []
    list.push({
      userId: row.userId,
      name: row.name,
      email: row.email,
      role: row.role,
      color: row.color,
      joinedAt: row.joinedAt.toISOString(),
    })
    byCalendar.set(row.calendarId, list)
  }
  return byCalendar
}

const calendarColumns = {
  id: calendars.id,
  name: calendars.name,
  description: calendars.description,
  createdAt: calendars.createdAt,
  creatorId: users.id,
  creatorName: users.name,
  eventCount: sql<number>`(select count(*)::int from events e where e.calendar_id = "calendars"."id" and e.series_id is null and not e.cancelled)`,
}

type CalendarRow = {
  id: string
  name: string
  description: string | null
  createdAt: Date
  creatorId: string
  creatorName: string
  eventCount: number
}

const toAdminCalendar = (row: CalendarRow, members: AdminMemberDTO[]): AdminCalendarDTO => ({
  id: row.id,
  name: row.name,
  description: row.description,
  createdAt: row.createdAt.toISOString(),
  createdBy: { id: row.creatorId, name: row.creatorName },
  members,
  eventCount: row.eventCount,
})

export async function listAdminCalendars(db: Db): Promise<AdminCalendarDTO[]> {
  const rows = await db
    .select(calendarColumns)
    .from(calendars)
    .innerJoin(users, eq(users.id, calendars.createdBy))
    .orderBy(desc(calendars.createdAt), asc(calendars.name))
  const members = await membersByCalendar(
    db,
    rows.map((row) => row.id),
  )
  return rows.map((row) => toAdminCalendar(row, members.get(row.id) ?? []))
}

const eventColumns = {
  id: events.id,
  calendarId: events.calendarId,
  calendarName: calendars.name,
  creatorId: events.createdBy,
  creatorName: users.name,
  title: events.title,
  allDay: events.allDay,
  startsAt: events.startsAt,
  endsAt: events.endsAt,
  timezone: events.timezone,
  category: events.category,
  color: events.color,
  memberColor: calendarMembers.color,
  recurrence: events.recurrence,
  private: events.private,
  createdAt: events.createdAt,
}

type EventRow = {
  id: string
  calendarId: string
  calendarName: string
  creatorId: string
  creatorName: string
  title: string
  allDay: boolean
  startsAt: Date
  endsAt: Date
  timezone: string
  category: AdminEventDTO['category']
  color: string | null
  memberColor: string | null
  recurrence: { freq: AdminEventDTO['recurrence'] } | null
  private: boolean
  createdAt: Date
}

/** Los eventos privados ajenos llegan redactados también al panel: solo calendario y horario. */
export function toAdminEvent(row: EventRow, viewerId: string): AdminEventDTO {
  const masked = row.private && row.creatorId !== viewerId
  return {
    id: row.id,
    calendar: { id: row.calendarId, name: row.calendarName },
    createdBy: masked ? { id: '', name: '' } : { id: row.creatorId, name: row.creatorName },
    title: masked ? '' : row.title,
    allDay: row.allDay,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt.toISOString(),
    timezone: row.timezone,
    category: masked ? 'other' : row.category,
    color: masked ? DEFAULT_EVENT_COLOR : (row.color ?? row.memberColor ?? DEFAULT_EVENT_COLOR),
    recurrence: masked ? null : (row.recurrence?.freq ?? null),
    private: row.private,
    masked,
    createdAt: row.createdAt.toISOString(),
  }
}

function eventsQuery(db: Db) {
  return db
    .select(eventColumns)
    .from(events)
    .innerJoin(calendars, eq(calendars.id, events.calendarId))
    .innerJoin(users, eq(users.id, events.createdBy))
    .leftJoin(
      calendarMembers,
      and(
        eq(calendarMembers.calendarId, events.calendarId),
        eq(calendarMembers.userId, events.createdBy),
      ),
    )
}

/** Sigue vigente: termina en el futuro o es una serie sin fin (o con fin futuro). */
function upcomingCondition(now: Date): SQL {
  const today = now.toISOString().slice(0, 10)
  return or(
    gt(events.endsAt, now),
    and(
      isNotNull(events.recurrence),
      sql`(${events.recurrence}->>'until' is null or ${events.recurrence}->>'until' >= ${today})`,
    ),
  )!
}

export async function listAdminEvents(
  db: Db,
  viewerId: string,
  query: AdminEventsQuery,
  now = new Date(),
): Promise<AdminEventsPageDTO> {
  const filters: SQL[] = [isNull(events.seriesId), eq(events.cancelled, false)]
  if (query.calendarId) filters.push(eq(events.calendarId, query.calendarId))
  if (query.when === 'upcoming') filters.push(upcomingCondition(now))
  if (query.when === 'past') filters.push(sql`not (${upcomingCondition(now)})`)
  if (query.q) {
    const pattern = `%${query.q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`
    // Los privados ajenos no se buscan por título: eso revelaría su contenido.
    filters.push(
      or(
        ilike(calendars.name, pattern),
        and(
          ilike(events.title, pattern),
          or(eq(events.private, false), eq(events.createdBy, viewerId)),
        ),
      )!,
    )
  }
  const where = and(...filters)
  const order = query.when === 'upcoming' ? asc(events.startsAt) : desc(events.startsAt)
  const [rows, [total]] = await Promise.all([
    eventsQuery(db)
      .where(where)
      .orderBy(order, asc(events.id))
      .limit(query.limit)
      .offset(query.offset),
    db
      .select({ total: count() })
      .from(events)
      .innerJoin(calendars, eq(calendars.id, events.calendarId))
      .where(where),
  ])
  return {
    data: rows.map((row) => toAdminEvent(row as EventRow, viewerId)),
    total: total!.total,
  }
}

export async function getAdminCalendar(
  db: Db,
  viewerId: string,
  calendarId: string,
  now = new Date(),
): Promise<AdminCalendarDetailDTO> {
  assertUuid(calendarId, 'calendar_not_found')
  const [row] = await db
    .select(calendarColumns)
    .from(calendars)
    .innerJoin(users, eq(users.id, calendars.createdBy))
    .where(eq(calendars.id, calendarId))
  if (!row) throw httpError(404, 'calendar_not_found', 'Calendar not found')

  const [members, [inv], [openPolls], upcoming] = await Promise.all([
    membersByCalendar(db, [calendarId]),
    db
      .select({ total: count() })
      .from(invitations)
      .where(and(eq(invitations.calendarId, calendarId), gt(invitations.expiresAt, now))),
    db
      .select({ total: count() })
      .from(polls)
      .where(and(eq(polls.calendarId, calendarId), eq(polls.status, 'open'))),
    listAdminEvents(
      db,
      viewerId,
      { calendarId, when: 'upcoming', limit: ADMIN_CALENDAR_EVENTS_LIMIT, offset: 0 },
      now,
    ),
  ])
  const eventList =
    upcoming.data.length > 0
      ? upcoming.data
      : (
          await listAdminEvents(
            db,
            viewerId,
            { calendarId, when: 'past', limit: ADMIN_CALENDAR_EVENTS_LIMIT, offset: 0 },
            now,
          )
        ).data
  return {
    ...toAdminCalendar(row, members.get(calendarId) ?? []),
    pendingInvitations: inv!.total,
    openPolls: openPolls!.total,
    events: eventList,
  }
}

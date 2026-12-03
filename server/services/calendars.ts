import { and, eq, sql } from 'drizzle-orm'
import type { Db } from '../db'
import { calendarMembers, calendars, users } from '../db/schema'
import { MEMBER_COLORS, ROLE_RANK } from '../../shared/constants'
import type {
  CalendarDetailDTO,
  CalendarRole,
  CalendarSummaryDTO,
  MemberDTO,
} from '../../shared/types/api'
import { logActivity } from './activity'
import { httpError, type ErrorCode } from './errors'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function assertUuid(value: string | undefined, code: ErrorCode) {
  if (!value || !UUID_RE.test(value)) throw httpError(404, code, 'Not found')
  return value
}

export async function pickMemberColor(db: Db, calendarId: string): Promise<string> {
  const used = await db
    .select({ color: calendarMembers.color })
    .from(calendarMembers)
    .where(eq(calendarMembers.calendarId, calendarId))
  const taken = new Set(used.map((row) => row.color.toLowerCase()))
  return (
    MEMBER_COLORS.find((color) => !taken.has(color)) ??
    MEMBER_COLORS[used.length % MEMBER_COLORS.length]!
  )
}

export async function createCalendar(
  db: Db,
  userId: string,
  input: { name: string; description?: string },
): Promise<CalendarDetailDTO> {
  return db.transaction(async (tx) => {
    const [calendar] = await tx
      .insert(calendars)
      .values({ name: input.name, description: input.description ?? null, createdBy: userId })
      .returning()
    await tx
      .insert(calendarMembers)
      .values({ calendarId: calendar!.id, userId, role: 'owner', color: MEMBER_COLORS[0] })
    return {
      id: calendar!.id,
      name: calendar!.name,
      description: calendar!.description,
      role: 'owner' as const,
    }
  })
}

export async function listCalendars(db: Db, userId: string): Promise<CalendarSummaryDTO[]> {
  const rows = await db
    .select({
      id: calendars.id,
      name: calendars.name,
      description: calendars.description,
      role: calendarMembers.role,
      color: calendarMembers.color,
      memberCount: sql<number>`(select count(*)::int from calendar_members m where m.calendar_id = ${calendars.id})`,
    })
    .from(calendarMembers)
    .innerJoin(calendars, eq(calendars.id, calendarMembers.calendarId))
    .where(eq(calendarMembers.userId, userId))
    .orderBy(calendars.name)
  return rows
}

/** Un no miembro recibe 404 (no se revela la existencia); un rol insuficiente recibe 403. */
export async function requireMembership(
  db: Db,
  userId: string,
  calendarId: string,
  minRole: CalendarRole = 'viewer',
) {
  assertUuid(calendarId, 'calendar_not_found')
  const membership = await db.query.calendarMembers.findFirst({
    where: and(eq(calendarMembers.calendarId, calendarId), eq(calendarMembers.userId, userId)),
  })
  if (!membership) throw httpError(404, 'calendar_not_found', 'Calendar not found')
  if (ROLE_RANK[membership.role] < ROLE_RANK[minRole]) {
    throw httpError(403, 'forbidden', 'Insufficient permissions')
  }
  return membership
}

export async function getCalendar(
  db: Db,
  userId: string,
  calendarId: string,
): Promise<CalendarDetailDTO> {
  const membership = await requireMembership(db, userId, calendarId)
  const calendar = await db.query.calendars.findFirst({ where: eq(calendars.id, calendarId) })
  return {
    id: calendar!.id,
    name: calendar!.name,
    description: calendar!.description,
    role: membership.role,
  }
}

export async function updateCalendar(
  db: Db,
  userId: string,
  calendarId: string,
  input: { name: string; description?: string },
): Promise<CalendarDetailDTO> {
  await requireMembership(db, userId, calendarId, 'owner')
  const [updated] = await db
    .update(calendars)
    .set({ name: input.name, description: input.description ?? null })
    .where(eq(calendars.id, calendarId))
    .returning()
  await logActivity(db, {
    calendarId,
    actorId: userId,
    entityType: 'calendar',
    entityId: calendarId,
    action: 'updated',
    metadata: { name: updated!.name },
  })
  return {
    id: updated!.id,
    name: updated!.name,
    description: updated!.description,
    role: 'owner',
  }
}

export async function deleteCalendar(db: Db, userId: string, calendarId: string): Promise<void> {
  await requireMembership(db, userId, calendarId, 'owner')
  await db.delete(calendars).where(eq(calendars.id, calendarId))
}

export async function listMembers(
  db: Db,
  userId: string,
  calendarId: string,
): Promise<MemberDTO[]> {
  await requireMembership(db, userId, calendarId)
  return db
    .select({
      userId: users.id,
      name: users.name,
      email: users.email,
      role: calendarMembers.role,
      color: calendarMembers.color,
    })
    .from(calendarMembers)
    .innerJoin(users, eq(users.id, calendarMembers.userId))
    .where(eq(calendarMembers.calendarId, calendarId))
    .orderBy(calendarMembers.joinedAt)
}

async function countOwners(db: Db, calendarId: string): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(calendarMembers)
    .where(and(eq(calendarMembers.calendarId, calendarId), eq(calendarMembers.role, 'owner')))
  return row?.count ?? 0
}

async function findTarget(db: Db, calendarId: string, targetUserId: string) {
  assertUuid(targetUserId, 'member_not_found')
  const target = await db.query.calendarMembers.findFirst({
    where: and(
      eq(calendarMembers.calendarId, calendarId),
      eq(calendarMembers.userId, targetUserId),
    ),
  })
  if (!target) throw httpError(404, 'member_not_found', 'Member not found')
  return target
}

export async function updateMember(
  db: Db,
  actorId: string,
  calendarId: string,
  targetUserId: string,
  input: { role?: CalendarRole; color?: string },
): Promise<void> {
  const actor = await requireMembership(db, actorId, calendarId)
  const target = await findTarget(db, calendarId, targetUserId)
  const changes: Partial<typeof calendarMembers.$inferInsert> = {}

  if (input.role !== undefined) {
    if (actor.role !== 'owner') throw httpError(403, 'forbidden', 'Insufficient permissions')
    if (
      target.role === 'owner' &&
      input.role !== 'owner' &&
      (await countOwners(db, calendarId)) <= 1
    ) {
      throw httpError(409, 'last_owner', 'Calendar needs at least one owner')
    }
    changes.role = input.role
  }

  if (input.color !== undefined) {
    if (actorId !== targetUserId) throw httpError(403, 'forbidden', 'Insufficient permissions')
    const color = input.color.toLowerCase()
    const clash = await db.query.calendarMembers.findFirst({
      where: and(eq(calendarMembers.calendarId, calendarId), eq(calendarMembers.color, color)),
    })
    if (clash && clash.userId !== targetUserId) {
      throw httpError(409, 'color_taken', 'Color already in use')
    }
    changes.color = color
  }

  await db
    .update(calendarMembers)
    .set(changes)
    .where(
      and(eq(calendarMembers.calendarId, calendarId), eq(calendarMembers.userId, targetUserId)),
    )
  if (changes.role && changes.role !== target.role) {
    await logActivity(db, {
      calendarId,
      actorId,
      entityType: 'member',
      entityId: targetUserId,
      action: 'role_changed',
      metadata: {
        memberName: await memberName(db, targetUserId),
        fromRole: target.role,
        role: changes.role,
      },
    })
  }
}

async function memberName(db: Db, userId: string) {
  const [row] = await db.select({ name: users.name }).from(users).where(eq(users.id, userId))
  return row?.name
}

export async function removeMember(
  db: Db,
  actorId: string,
  calendarId: string,
  targetUserId: string,
): Promise<void> {
  const actor = await requireMembership(db, actorId, calendarId)
  const target = await findTarget(db, calendarId, targetUserId)

  if (actorId !== targetUserId && actor.role !== 'owner') {
    throw httpError(403, 'forbidden', 'Insufficient permissions')
  }
  if (target.role === 'owner' && (await countOwners(db, calendarId)) <= 1) {
    throw httpError(409, 'last_owner', 'Calendar needs at least one owner')
  }

  await db
    .delete(calendarMembers)
    .where(
      and(eq(calendarMembers.calendarId, calendarId), eq(calendarMembers.userId, targetUserId)),
    )
  await logActivity(db, {
    calendarId,
    actorId,
    entityType: 'member',
    entityId: targetUserId,
    action: actorId === targetUserId ? 'left' : 'removed',
    metadata: { memberName: await memberName(db, targetUserId) },
  })
}

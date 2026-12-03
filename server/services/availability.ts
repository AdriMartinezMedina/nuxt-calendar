import { and, count, eq, gt, inArray, lt } from 'drizzle-orm'
import type { Db } from '../db'
import { availabilityBlocks, calendarMembers } from '../db/schema'
import { MAX_AVAILABILITY_BLOCKS, MAX_RANGE_DAYS } from '../../shared/constants'
import type { AvailabilityInput } from '../../shared/schemas/availability'
import type { AvailabilityBlockDTO, AvailabilityStatus } from '../../shared/types/api'
import { planOverlap, resolveStatus } from '../../shared/utils/availability'
import { logActivity } from './activity'
import { assertUuid, requireMembership } from './calendars'
import { httpError } from './errors'

const DAY_MS = 24 * 60 * 60 * 1000

/** La nota solo se devuelve a su autor. */
function toDTO(
  row: typeof availabilityBlocks.$inferSelect,
  viewerId: string,
): AvailabilityBlockDTO {
  return {
    id: row.id,
    userId: row.userId,
    status: row.status,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt.toISOString(),
    note: row.userId === viewerId ? row.note : null,
    createdAt: row.createdAt.toISOString(),
  }
}

/** Valida `from`/`to` (ISO con zona horaria) y limita el rango. */
export function parseInstantRange(from: unknown, to: unknown) {
  const start = typeof from === 'string' ? Date.parse(from) : NaN
  const end = typeof to === 'string' ? Date.parse(to) : NaN
  const valid =
    !Number.isNaN(start) &&
    !Number.isNaN(end) &&
    end > start &&
    end - start <= MAX_RANGE_DAYS * DAY_MS
  if (!valid) throw httpError(422, 'invalid_range', 'Invalid date range')
  return { from: new Date(start), to: new Date(end) }
}

/** Bloques que se solapan con el rango, de todos los miembros. */
export async function listAvailability(
  db: Db,
  userId: string,
  calendarId: string,
  range: { from: Date; to: Date },
): Promise<AvailabilityBlockDTO[]> {
  await requireMembership(db, userId, calendarId)
  const rows = await db
    .select()
    .from(availabilityBlocks)
    .where(
      and(
        eq(availabilityBlocks.calendarId, calendarId),
        lt(availabilityBlocks.startsAt, range.to),
        gt(availabilityBlocks.endsAt, range.from),
      ),
    )
    .orderBy(availabilityBlocks.startsAt, availabilityBlocks.id)
  return rows.map((row) => toDTO(row, userId))
}

/** Estado en `at` de cada miembro del calendario (disponible si no tiene bloques activos). */
export async function currentStatuses(
  db: Db,
  calendarId: string,
  at: Date = new Date(),
): Promise<Record<string, AvailabilityStatus>> {
  const members = await db
    .select({ userId: calendarMembers.userId })
    .from(calendarMembers)
    .where(eq(calendarMembers.calendarId, calendarId))
  const rows = await db
    .select()
    .from(availabilityBlocks)
    .where(
      and(
        eq(availabilityBlocks.calendarId, calendarId),
        lt(availabilityBlocks.startsAt, new Date(at.getTime() + 1)),
        gt(availabilityBlocks.endsAt, at),
      ),
    )
  return Object.fromEntries(
    members.map(({ userId }) => [
      userId,
      resolveStatus(
        rows.filter((row) => row.userId === userId),
        at,
      ),
    ]),
  )
}

/** Cada miembro gestiona solo lo suyo, sea cual sea su rol (también los lectores). */
export async function setAvailability(
  db: Db,
  userId: string,
  calendarId: string,
  input: AvailabilityInput,
  now: Date = new Date(),
): Promise<AvailabilityBlockDTO> {
  await requireMembership(db, userId, calendarId)
  const startsAt = new Date(input.startsAt)
  const endsAt = new Date(input.endsAt)

  const row = await db.transaction(async (tx) => {
    const mine = and(
      eq(availabilityBlocks.calendarId, calendarId),
      eq(availabilityBlocks.userId, userId),
    )
    const overlapping = await tx
      .select()
      .from(availabilityBlocks)
      .where(
        and(mine, lt(availabilityBlocks.startsAt, endsAt), gt(availabilityBlocks.endsAt, startsAt)),
      )
    const plan = planOverlap(overlapping, { startsAt, endsAt })

    const [{ active } = { active: 0 }] = await tx
      .select({ active: count() })
      .from(availabilityBlocks)
      .where(and(mine, gt(availabilityBlocks.endsAt, now)))
    const removedActive = overlapping.filter(
      (b) => plan.remove.includes(b.id) && b.endsAt > now,
    ).length
    if (active - removedActive + plan.split.length + 1 > MAX_AVAILABILITY_BLOCKS) {
      throw httpError(422, 'availability_limit', 'Too many availability blocks')
    }

    if (plan.remove.length) {
      await tx.delete(availabilityBlocks).where(inArray(availabilityBlocks.id, plan.remove))
    }
    for (const trimmed of plan.trim) {
      await tx
        .update(availabilityBlocks)
        .set({ startsAt: trimmed.startsAt, endsAt: trimmed.endsAt })
        .where(eq(availabilityBlocks.id, trimmed.id))
    }
    if (plan.split.length) {
      await tx
        .insert(availabilityBlocks)
        .values(plan.split.map((piece) => ({ calendarId, userId, ...piece })))
    }
    const [created] = await tx
      .insert(availabilityBlocks)
      .values({ calendarId, userId, status: input.status, startsAt, endsAt, note: input.note })
      .returning()
    return created!
  })

  await logActivity(db, {
    calendarId,
    actorId: userId,
    entityType: 'availability',
    entityId: row.id,
    action: 'created',
    metadata: {
      status: row.status,
      from: row.startsAt.toISOString(),
      to: row.endsAt.toISOString(),
    },
  })
  return toDTO(row, userId)
}

export async function deleteAvailability(
  db: Db,
  userId: string,
  calendarId: string,
  blockId: string,
) {
  await requireMembership(db, userId, calendarId)
  assertUuid(blockId, 'availability_not_found')
  const [row] = await db
    .select()
    .from(availabilityBlocks)
    .where(and(eq(availabilityBlocks.id, blockId), eq(availabilityBlocks.calendarId, calendarId)))
  if (!row) throw httpError(404, 'availability_not_found', 'Availability block not found')
  if (row.userId !== userId)
    throw httpError(403, 'forbidden', 'Only the author can delete this block')
  await db.delete(availabilityBlocks).where(eq(availabilityBlocks.id, blockId))
  await logActivity(db, {
    calendarId,
    actorId: userId,
    entityType: 'availability',
    entityId: blockId,
    action: 'deleted',
    metadata: {
      status: row.status,
      from: row.startsAt.toISOString(),
      to: row.endsAt.toISOString(),
    },
  })
}

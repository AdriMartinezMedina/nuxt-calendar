import { eq } from 'drizzle-orm'
import type { Db } from '../db'
import { calendarMembers, users } from '../db/schema'
import { freeSlotsQuerySchema } from '../../shared/schemas/free-slots'
import type { FreeSlotsDTO } from '../../shared/types/api'
import { findFreeSlots, wallToInstant, type MemberSchedule } from '../../shared/utils/free-slots'
import { addDaysIso } from '../../shared/utils/shifts'
import { listAvailability } from './availability'
import { requireMembership } from './calendars'
import { httpError } from './errors'
import { listBusyEvents } from './events'
import { listAssignments, listTemplates } from './shifts'

export function parseFreeSlotsQuery(query: unknown) {
  const result = freeSlotsQuerySchema.safeParse(query)
  if (!result.success) throw httpError(422, 'invalid_free_slots', 'Invalid free slots query')
  return result.data
}

/**
 * Huecos libres comunes de los miembros pedidos (todos por defecto). Cualquier miembro puede
 * consultar; la respuesta solo contiene horarios, nunca títulos ni datos de otras personas.
 */
export async function getFreeSlots(
  db: Db,
  userId: string,
  calendarId: string,
  rawQuery: unknown,
  now: Date = new Date(),
): Promise<FreeSlotsDTO> {
  await requireMembership(db, userId, calendarId)
  const query = parseFreeSlotsQuery(rawQuery)

  const calendarMemberIds = (
    await db
      .select({ userId: calendarMembers.userId })
      .from(calendarMembers)
      .where(eq(calendarMembers.calendarId, calendarId))
  ).map((row) => row.userId)
  const memberIds = query.members ?? calendarMemberIds
  if (memberIds.some((id) => !calendarMemberIds.includes(id))) {
    throw httpError(404, 'member_not_found', 'Member not found')
  }

  const [{ timezone: ownTimezone } = { timezone: 'UTC' }] = await db
    .select({ timezone: users.timezone })
    .from(users)
    .where(eq(users.id, userId))
  const timezone = query.tz ?? ownTimezone

  // Un día antes y dos después: los turnos nocturnos y los husos horarios cruzan los límites.
  const loadFrom = addDaysIso(query.from, -1)
  const loadTo = addDaysIso(query.to, 2)
  const instants = {
    from: wallToInstant(loadFrom, '00:00', timezone),
    to: wallToInstant(loadTo, '00:00', timezone),
  }
  const [templates, assignments, blocks, busyEvents] = await Promise.all([
    listTemplates(db, userId, calendarId),
    listAssignments(db, userId, calendarId, { from: loadFrom, to: query.to }),
    listAvailability(db, userId, calendarId, instants),
    listBusyEvents(db, calendarId, instants),
  ])
  const templateById = new Map(templates.map((template) => [template.id, template]))

  const schedules: MemberSchedule[] = memberIds.map((id) => ({
    userId: id,
    events: busyEvents
      .filter((event) => event.userIds.includes(id))
      .map(({ startsAt, endsAt, allDay }) => ({ startsAt, endsAt, allDay })),
    shifts: assignments.flatMap((assignment) => {
      const template = templateById.get(assignment.templateId)
      if (assignment.userId !== id || !template) return []
      const { startTime, endTime, blocksTime } = template
      return [{ date: assignment.date, startTime, endTime, blocksTime }]
    }),
    availability: blocks
      .filter((block) => block.userId === id)
      .map((block) => ({
        status: block.status,
        startsAt: new Date(block.startsAt),
        endsAt: new Date(block.endsAt),
      })),
  }))

  const slots = findFreeSlots(schedules, {
    from: query.from,
    to: query.to,
    timezone,
    durationMinutes: query.duration,
    windowStart: query.windowStart,
    windowEnd: query.windowEnd,
    limit: query.limit,
    now,
  })
  return {
    timezone,
    memberIds,
    slots: slots.map((slot) => ({
      startsAt: slot.startsAt.toISOString(),
      endsAt: slot.endsAt.toISOString(),
      suggestedStart: slot.suggestedStart.toISOString(),
      suggestedEnd: slot.suggestedEnd.toISOString(),
      score: slot.score,
    })),
  }
}

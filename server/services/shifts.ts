import { and, asc, count, eq, gte, inArray, lte, sql } from 'drizzle-orm'
import type { Db } from '../db'
import { calendarMembers, shiftAssignments, shiftTemplates, users } from '../db/schema'
import { MAX_RANGE_DAYS, MAX_SHIFT_TEMPLATES } from '../../shared/constants'
import type { ShiftBatchInput, ShiftTemplateInput } from '../../shared/schemas/shift'
import type { ShiftAssignmentDTO, ShiftTemplateDTO } from '../../shared/types/api'
import { daysBetween, crossesMidnight, isIsoDate } from '../../shared/utils/shifts'
import { logActivity } from './activity'
import { assertUuid, requireMembership } from './calendars'
import { httpError } from './errors'

function toDTO(row: typeof shiftTemplates.$inferSelect): ShiftTemplateDTO {
  return {
    id: row.id,
    name: row.name,
    code: row.code,
    color: row.color,
    startTime: row.startTime,
    endTime: row.endTime,
    crossesMidnight: crossesMidnight(row.startTime, row.endTime),
    blocksTime: row.blocksTime,
  }
}

/** Valida `from`/`to` (`YYYY-MM-DD`, ambos incluidos) y limita el rango. */
export function parseDateRange(from: unknown, to: unknown) {
  const valid =
    typeof from === 'string' &&
    typeof to === 'string' &&
    isIsoDate(from) &&
    isIsoDate(to) &&
    daysBetween(from, to) >= 0 &&
    daysBetween(from, to) < MAX_RANGE_DAYS
  if (!valid) throw httpError(422, 'invalid_range', 'Invalid date range')
  return { from: from as string, to: to as string }
}

export async function listTemplates(db: Db, userId: string, calendarId: string) {
  await requireMembership(db, userId, calendarId)
  const rows = await db
    .select()
    .from(shiftTemplates)
    .where(eq(shiftTemplates.calendarId, calendarId))
    .orderBy(asc(shiftTemplates.createdAt), asc(shiftTemplates.code))
  return rows.map(toDTO)
}

async function assertCodeFree(db: Db, calendarId: string, code: string, exceptId?: string) {
  const rows = await db
    .select({ id: shiftTemplates.id, code: shiftTemplates.code })
    .from(shiftTemplates)
    .where(eq(shiftTemplates.calendarId, calendarId))
  const taken = rows.some(
    (row) => row.id !== exceptId && row.code.toLowerCase() === code.toLowerCase(),
  )
  if (taken) throw httpError(409, 'shift_code_taken', 'Shift code already in use')
}

export async function createTemplate(
  db: Db,
  userId: string,
  calendarId: string,
  input: ShiftTemplateInput,
) {
  await requireMembership(db, userId, calendarId, 'editor')
  const [{ total } = { total: 0 }] = await db
    .select({ total: count() })
    .from(shiftTemplates)
    .where(eq(shiftTemplates.calendarId, calendarId))
  if (total >= MAX_SHIFT_TEMPLATES) throw httpError(422, 'shift_limit', 'Too many shift templates')
  await assertCodeFree(db, calendarId, input.code)
  const [row] = await db
    .insert(shiftTemplates)
    .values({ calendarId, ...input })
    .returning()
  await logActivity(db, {
    calendarId,
    actorId: userId,
    entityType: 'shift_template',
    entityId: row!.id,
    action: 'created',
    metadata: { name: row!.name, code: row!.code },
  })
  return toDTO(row!)
}

async function loadTemplate(db: Db, calendarId: string, templateId: string) {
  assertUuid(templateId, 'shift_not_found')
  const [row] = await db
    .select()
    .from(shiftTemplates)
    .where(and(eq(shiftTemplates.id, templateId), eq(shiftTemplates.calendarId, calendarId)))
  if (!row) throw httpError(404, 'shift_not_found', 'Shift template not found')
  return row
}

export async function updateTemplate(
  db: Db,
  userId: string,
  calendarId: string,
  templateId: string,
  input: ShiftTemplateInput,
) {
  await requireMembership(db, userId, calendarId, 'editor')
  await loadTemplate(db, calendarId, templateId)
  await assertCodeFree(db, calendarId, input.code, templateId)
  const [row] = await db
    .update(shiftTemplates)
    .set(input)
    .where(eq(shiftTemplates.id, templateId))
    .returning()
  await logActivity(db, {
    calendarId,
    actorId: userId,
    entityType: 'shift_template',
    entityId: templateId,
    action: 'updated',
    metadata: { name: row!.name, code: row!.code },
  })
  return toDTO(row!)
}

/** Eliminar una plantilla elimina también los turnos asignados con ella. */
export async function deleteTemplate(
  db: Db,
  userId: string,
  calendarId: string,
  templateId: string,
) {
  await requireMembership(db, userId, calendarId, 'editor')
  const template = await loadTemplate(db, calendarId, templateId)
  await db.delete(shiftTemplates).where(eq(shiftTemplates.id, templateId))
  await logActivity(db, {
    calendarId,
    actorId: userId,
    entityType: 'shift_template',
    entityId: templateId,
    action: 'deleted',
    metadata: { name: template.name, code: template.code },
  })
}

export async function listAssignments(
  db: Db,
  userId: string,
  calendarId: string,
  range: { from: string; to: string },
): Promise<ShiftAssignmentDTO[]> {
  await requireMembership(db, userId, calendarId)
  const rows = await db
    .select({
      userId: shiftAssignments.userId,
      date: shiftAssignments.date,
      templateId: shiftAssignments.templateId,
    })
    .from(shiftAssignments)
    .where(
      and(
        eq(shiftAssignments.calendarId, calendarId),
        gte(shiftAssignments.date, range.from),
        lte(shiftAssignments.date, range.to),
      ),
    )
    .orderBy(asc(shiftAssignments.date))
  return rows
}

/** Asigna (o, con `templateId: null`, borra) el turno de varios días de un miembro. */
export async function setAssignments(
  db: Db,
  userId: string,
  calendarId: string,
  input: ShiftBatchInput,
) {
  await requireMembership(db, userId, calendarId, 'editor')
  const target = await db.query.calendarMembers.findFirst({
    where: and(
      eq(calendarMembers.calendarId, calendarId),
      eq(calendarMembers.userId, input.userId),
    ),
  })
  if (!target) throw httpError(404, 'member_not_found', 'Member not found')

  // Si una fecha se repite, gana la última.
  const byDate = new Map(input.assignments.map((a) => [a.date, a.templateId]))
  const templateIds = [...new Set([...byDate.values()].filter((id): id is string => id !== null))]
  if (templateIds.length) {
    const found = await db
      .select({ id: shiftTemplates.id })
      .from(shiftTemplates)
      .where(
        and(eq(shiftTemplates.calendarId, calendarId), inArray(shiftTemplates.id, templateIds)),
      )
    if (found.length !== templateIds.length) {
      throw httpError(404, 'shift_not_found', 'Shift template not found')
    }
  }

  const toClear = [...byDate].filter(([, id]) => id === null).map(([date]) => date)
  const toSet = [...byDate]
    .filter((entry): entry is [string, string] => entry[1] !== null)
    .map(([date, templateId]) => ({ calendarId, userId: input.userId, date, templateId }))

  await db.transaction(async (tx) => {
    const [memberName] = await tx
      .select({ name: users.name })
      .from(users)
      .where(eq(users.id, input.userId))
    if (toClear.length) {
      await tx
        .delete(shiftAssignments)
        .where(
          and(
            eq(shiftAssignments.calendarId, calendarId),
            eq(shiftAssignments.userId, input.userId),
            inArray(shiftAssignments.date, toClear),
          ),
        )
    }
    if (toSet.length) {
      await tx
        .insert(shiftAssignments)
        .values(toSet)
        .onConflictDoUpdate({
          target: [shiftAssignments.calendarId, shiftAssignments.userId, shiftAssignments.date],
          set: { templateId: sql`excluded.template_id` },
        })
    }
    if (toSet.length || toClear.length) {
      await logActivity(tx, {
        calendarId,
        actorId: userId,
        entityType: 'shift_assignment',
        entityId: input.userId,
        action: 'assigned',
        metadata: { memberName: memberName?.name, updated: toSet.length, cleared: toClear.length },
      })
    }
  })
  return { updated: toSet.length, cleared: toClear.length }
}

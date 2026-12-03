import { and, desc, eq, getTableColumns, lt, or } from 'drizzle-orm'
import type { Db } from '../db'
import { activityLog, users } from '../db/schema'
import { ACTIVITY_DEFAULT_LIMIT, ACTIVITY_MAX_LIMIT } from '../../shared/constants'
import type {
  ActivityAction,
  ActivityDTO,
  ActivityEntityType,
  ActivityMetadata,
  ActivityPageDTO,
} from '../../shared/types/api'
import { isHiddenFrom } from '../../shared/utils/event-privacy'
import { requireMembership } from './calendars'
import { httpError } from './errors'

/** Acepta `db` o una transacción: así el registro puede ir en la misma operación. */
type Writer = Pick<Db, 'insert'>

export interface ActivityInput {
  calendarId: string
  actorId: string
  entityType: ActivityEntityType
  entityId?: string | null
  action: ActivityAction
  metadata?: ActivityMetadata
}

// Lista blanca: nunca se persiste ni se devuelve nada fuera de estas claves (emails, tokens…).
const METADATA_KEYS = [
  'title',
  'name',
  'code',
  'memberName',
  'status',
  'role',
  'fromRole',
  'scope',
  'from',
  'to',
  'updated',
  'cleared',
  'private',
] as const satisfies readonly (keyof ActivityMetadata)[]

function pickMetadata(source: ActivityMetadata): ActivityMetadata {
  const picked: Record<string, unknown> = {}
  for (const key of METADATA_KEYS) {
    if (source[key] !== undefined) picked[key] = source[key]
  }
  return picked as ActivityMetadata
}

export async function logActivity(db: Writer, input: ActivityInput) {
  await db.insert(activityLog).values({
    calendarId: input.calendarId,
    actorId: input.actorId,
    entityType: input.entityType,
    entityId: input.entityId ?? null,
    action: input.action,
    metadata: pickMetadata(input.metadata ?? {}),
    // Con precisión de ms el cursor por fecha es exacto.
    createdAt: new Date(),
  })
}

function encodeCursor(row: { createdAt: Date; id: string }) {
  return Buffer.from(`${row.createdAt.getTime()}|${row.id}`).toString('base64url')
}

function decodeCursor(value: string) {
  const [time = '', id = ''] = Buffer.from(value, 'base64url').toString().split('|')
  const date = new Date(Number(time))
  const valid = /^\d+$/.test(time) && !Number.isNaN(date.getTime()) && /^[0-9a-f-]{36}$/i.test(id)
  if (!valid) throw httpError(422, 'invalid_cursor', 'Invalid cursor')
  return { createdAt: date, id }
}

/** Entradas de eventos privados ajenos: solo queda la acción; sin título, sin actor. */
function toDTO(
  row: typeof activityLog.$inferSelect & { actorName: string },
  userId: string,
): ActivityDTO {
  const metadata = pickMetadata(row.metadata)
  const hidden =
    row.entityType === 'event' &&
    isHiddenFrom({ private: !!metadata.private, createdBy: { id: row.actorId } }, userId)
  const base = {
    id: row.id,
    action: row.action,
    entityType: row.entityType,
    entityId: row.entityId,
    createdAt: row.createdAt.toISOString(),
  }
  if (!hidden) return { ...base, actor: { id: row.actorId, name: row.actorName }, metadata }
  return {
    ...base,
    actor: null,
    metadata: { private: true, masked: true, from: metadata.from, to: metadata.to },
  }
}

export async function listActivity(
  db: Db,
  userId: string,
  calendarId: string,
  options: { limit?: number; before?: string } = {},
): Promise<ActivityPageDTO> {
  await requireMembership(db, userId, calendarId)
  const limit = Math.min(
    Math.max(Math.trunc(options.limit ?? ACTIVITY_DEFAULT_LIMIT) || ACTIVITY_DEFAULT_LIMIT, 1),
    ACTIVITY_MAX_LIMIT,
  )
  const cursor = options.before ? decodeCursor(options.before) : undefined

  const rows = await db
    .select({ ...getTableColumns(activityLog), actorName: users.name })
    .from(activityLog)
    .innerJoin(users, eq(users.id, activityLog.actorId))
    .where(
      and(
        eq(activityLog.calendarId, calendarId),
        cursor
          ? or(
              lt(activityLog.createdAt, cursor.createdAt),
              and(eq(activityLog.createdAt, cursor.createdAt), lt(activityLog.id, cursor.id)),
            )
          : undefined,
      ),
    )
    .orderBy(desc(activityLog.createdAt), desc(activityLog.id))
    .limit(limit + 1)

  const page = rows.slice(0, limit)
  return {
    data: page.map((row) => toDTO(row, userId)),
    nextCursor: rows.length > limit ? encodeCursor(page[page.length - 1]!) : null,
  }
}

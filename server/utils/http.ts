import { createError, getQuery, readBody, type H3Event } from 'h3'
import type { ZodType } from 'zod'
import { scopeSchema } from '../../shared/schemas/event'
import type { RecurrenceScope } from '../../shared/types/api'

export async function parseBody<T>(event: H3Event, schema: ZodType<T>): Promise<T> {
  const result = schema.safeParse(await readBody(event))
  if (!result.success) {
    throw createError({
      statusCode: 422,
      statusMessage: 'Validation failed',
      data: { code: 'validation_error', issues: result.error.issues.map((i) => i.message) },
    })
  }
  return result.data
}

export const ok = <T>(data: T) => ({ data })

/** Lee `?scope=` (single | following | all); por defecto `all`. */
export function parseScope(event: H3Event): RecurrenceScope {
  const result = scopeSchema.safeParse(getQuery(event).scope || undefined)
  if (!result.success) {
    throw createError({
      statusCode: 422,
      statusMessage: 'Validation failed',
      data: { code: 'validation_error', issues: ['scope'] },
    })
  }
  return result.data
}

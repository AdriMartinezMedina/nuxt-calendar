import { createError, getQuery } from 'h3'
import { useDb } from '../../db'
import { listAdminEvents } from '../../services/admin'
import { adminEventsQuerySchema } from '../../../shared/schemas/admin'
import { requireAdmin } from '../../utils/admin-guard'

export default defineEventHandler(async (event) => {
  const admin = await requireAdmin(event)
  const query = adminEventsQuerySchema.safeParse(getQuery(event))
  if (!query.success) {
    throw createError({
      statusCode: 422,
      statusMessage: 'Validation failed',
      data: { code: 'validation_error', issues: query.error.issues.map((i) => i.message) },
    })
  }
  // Ya trae la forma { data, total }.
  return listAdminEvents(useDb(), admin.id, query.data)
})

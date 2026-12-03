import { useDb } from '../../../db'
import { listActivity } from '../../../services/activity'
import { activityQuerySchema } from '../../../../shared/schemas/activity'

export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event)
  const query = activityQuerySchema.safeParse(getQuery(event))
  if (!query.success) {
    throw createError({
      statusCode: 422,
      statusMessage: 'Validation failed',
      data: { code: 'validation_error', issues: query.error.issues.map((i) => i.message) },
    })
  }
  return listActivity(useDb(), user.id, getRouterParam(event, 'id') ?? '', query.data)
})

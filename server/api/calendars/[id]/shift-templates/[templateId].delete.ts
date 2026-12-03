import { useDb } from '../../../../db'
import { deleteTemplate } from '../../../../services/shifts'
import { ok } from '../../../../utils/http'

export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event)
  await deleteTemplate(
    useDb(),
    user.id,
    getRouterParam(event, 'id') ?? '',
    getRouterParam(event, 'templateId') ?? '',
  )
  return ok(null)
})

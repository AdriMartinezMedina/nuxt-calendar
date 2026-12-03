import { useDb } from '../../../../db'
import { listTemplates } from '../../../../services/shifts'
import { ok } from '../../../../utils/http'

export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event)
  return ok(await listTemplates(useDb(), user.id, getRouterParam(event, 'id') ?? ''))
})

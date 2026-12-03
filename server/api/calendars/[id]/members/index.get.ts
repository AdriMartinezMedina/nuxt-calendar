import { useDb } from '../../../../db'
import { listMembers } from '../../../../services/calendars'
import { ok } from '../../../../utils/http'

export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event)
  return ok(await listMembers(useDb(), user.id, getRouterParam(event, 'id') ?? ''))
})

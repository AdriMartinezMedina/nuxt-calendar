import { useDb } from '../../../../db'
import { listPolls } from '../../../../services/polls'
import { ok } from '../../../../utils/http'

export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event)
  return ok(await listPolls(useDb(), user.id, getRouterParam(event, 'id') ?? ''))
})

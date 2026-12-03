import { useDb } from '../../../../../db'
import { deletePoll } from '../../../../../services/polls'
import { ok } from '../../../../../utils/http'

export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event)
  await deletePoll(
    useDb(),
    user.id,
    getRouterParam(event, 'id') ?? '',
    getRouterParam(event, 'pollId') ?? '',
  )
  return ok(null)
})

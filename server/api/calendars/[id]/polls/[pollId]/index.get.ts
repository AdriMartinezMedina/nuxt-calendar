import { useDb } from '../../../../../db'
import { getPoll } from '../../../../../services/polls'
import { ok } from '../../../../../utils/http'

export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event)
  return ok(
    await getPoll(
      useDb(),
      user.id,
      getRouterParam(event, 'id') ?? '',
      getRouterParam(event, 'pollId') ?? '',
    ),
  )
})

import { useDb } from '../../../../../db'
import { buildVotesSchema } from '../../../../../../shared/schemas/poll'
import { setVotes } from '../../../../../services/polls'
import { ok, parseBody } from '../../../../../utils/http'

export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event)
  const input = await parseBody(event, buildVotesSchema())
  return ok(
    await setVotes(
      useDb(),
      user.id,
      getRouterParam(event, 'id') ?? '',
      getRouterParam(event, 'pollId') ?? '',
      input,
    ),
  )
})

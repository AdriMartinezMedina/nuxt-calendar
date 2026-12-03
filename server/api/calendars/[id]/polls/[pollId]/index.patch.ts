import { useDb } from '../../../../../db'
import { buildPollUpdateSchema } from '../../../../../../shared/schemas/poll'
import { updatePoll } from '../../../../../services/polls'
import { ok, parseBody } from '../../../../../utils/http'

export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event)
  const input = await parseBody(event, buildPollUpdateSchema())
  return ok(
    await updatePoll(
      useDb(),
      user.id,
      getRouterParam(event, 'id') ?? '',
      getRouterParam(event, 'pollId') ?? '',
      input,
    ),
  )
})

import { useDb } from '../../../../../db'
import { buildConfirmPollSchema } from '../../../../../../shared/schemas/poll'
import { confirmPoll } from '../../../../../services/polls'
import { ok, parseBody } from '../../../../../utils/http'

export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event)
  const { optionId } = await parseBody(event, buildConfirmPollSchema())
  return ok(
    await confirmPoll(
      useDb(),
      user.id,
      getRouterParam(event, 'id') ?? '',
      getRouterParam(event, 'pollId') ?? '',
      optionId,
    ),
  )
})

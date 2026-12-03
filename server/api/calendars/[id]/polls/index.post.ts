import { useDb } from '../../../../db'
import { buildPollSchema } from '../../../../../shared/schemas/poll'
import { createPoll } from '../../../../services/polls'
import { ok, parseBody } from '../../../../utils/http'

export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event)
  const input = await parseBody(event, buildPollSchema())
  const poll = await createPoll(useDb(), user.id, getRouterParam(event, 'id') ?? '', input)
  setResponseStatus(event, 201)
  return ok(poll)
})

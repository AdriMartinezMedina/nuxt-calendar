import { useDb } from '../../../../db'
import { buildEventSchema } from '../../../../../shared/schemas/event'
import { createEvent } from '../../../../services/events'
import { ok, parseBody } from '../../../../utils/http'

export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event)
  const input = await parseBody(event, buildEventSchema())
  setResponseStatus(event, 201)
  return ok(await createEvent(useDb(), user.id, getRouterParam(event, 'id') ?? '', input))
})

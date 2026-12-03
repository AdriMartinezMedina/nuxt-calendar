import { useDb } from '../../../../db'
import { buildEventSchema } from '../../../../../shared/schemas/event'
import { updateEvent } from '../../../../services/events'
import { ok, parseBody, parseScope } from '../../../../utils/http'

export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event)
  const input = await parseBody(event, buildEventSchema())
  return ok(
    await updateEvent(
      useDb(),
      user.id,
      getRouterParam(event, 'id') ?? '',
      getRouterParam(event, 'eventId') ?? '',
      input,
      parseScope(event),
    ),
  )
})

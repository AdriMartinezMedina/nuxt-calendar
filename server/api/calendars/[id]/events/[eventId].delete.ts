import { useDb } from '../../../../db'
import { deleteEvent } from '../../../../services/events'
import { ok, parseScope } from '../../../../utils/http'

export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event)
  await deleteEvent(
    useDb(),
    user.id,
    getRouterParam(event, 'id') ?? '',
    getRouterParam(event, 'eventId') ?? '',
    parseScope(event),
  )
  return ok(null)
})

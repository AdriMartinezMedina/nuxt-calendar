import { useDb } from '../../../../db'
import { getEvent } from '../../../../services/events'
import { ok } from '../../../../utils/http'

export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event)
  return ok(
    await getEvent(
      useDb(),
      user.id,
      getRouterParam(event, 'id') ?? '',
      getRouterParam(event, 'eventId') ?? '',
    ),
  )
})

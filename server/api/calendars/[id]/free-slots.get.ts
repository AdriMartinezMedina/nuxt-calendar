import { useDb } from '../../../db'
import { getFreeSlots } from '../../../services/free-slots'
import { ok } from '../../../utils/http'

export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event)
  return ok(
    await getFreeSlots(useDb(), user.id, getRouterParam(event, 'id') ?? '', getQuery(event)),
  )
})

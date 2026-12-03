import { useDb } from '../../../../db'
import { deleteAvailability } from '../../../../services/availability'
import { ok } from '../../../../utils/http'

export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event)
  await deleteAvailability(
    useDb(),
    user.id,
    getRouterParam(event, 'id') ?? '',
    getRouterParam(event, 'blockId') ?? '',
  )
  return ok(null)
})

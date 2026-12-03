import { useDb } from '../../../../db'
import { removeMember } from '../../../../services/calendars'
import { ok } from '../../../../utils/http'

export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event)
  await removeMember(
    useDb(),
    user.id,
    getRouterParam(event, 'id') ?? '',
    getRouterParam(event, 'userId') ?? '',
  )
  return ok(null)
})

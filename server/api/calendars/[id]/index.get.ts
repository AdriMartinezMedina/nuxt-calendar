import { useDb } from '../../../db'
import { getCalendar } from '../../../services/calendars'
import { ok } from '../../../utils/http'

export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event)
  return ok(await getCalendar(useDb(), user.id, getRouterParam(event, 'id') ?? ''))
})

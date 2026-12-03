import { useDb } from '../../../db'
import { deleteCalendar } from '../../../services/calendars'
import { ok } from '../../../utils/http'

export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event)
  await deleteCalendar(useDb(), user.id, getRouterParam(event, 'id') ?? '')
  return ok(null)
})

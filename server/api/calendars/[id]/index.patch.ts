import { useDb } from '../../../db'
import { updateCalendar } from '../../../services/calendars'
import { buildCalendarSchema } from '../../../../shared/schemas/calendar'
import { ok, parseBody } from '../../../utils/http'

export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event)
  const input = await parseBody(event, buildCalendarSchema())
  return ok(await updateCalendar(useDb(), user.id, getRouterParam(event, 'id') ?? '', input))
})

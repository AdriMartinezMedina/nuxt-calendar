import { useDb } from '../../db'
import { createCalendar } from '../../services/calendars'
import { buildCalendarSchema } from '../../../shared/schemas/calendar'
import { ok, parseBody } from '../../utils/http'

export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event)
  const input = await parseBody(event, buildCalendarSchema())
  setResponseStatus(event, 201)
  return ok(await createCalendar(useDb(), user.id, input))
})

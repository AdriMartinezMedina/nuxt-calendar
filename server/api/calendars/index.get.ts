import { useDb } from '../../db'
import { listCalendars } from '../../services/calendars'
import { ok } from '../../utils/http'

export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event)
  return ok(await listCalendars(useDb(), user.id))
})

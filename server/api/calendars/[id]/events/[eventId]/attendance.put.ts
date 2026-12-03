import { useDb } from '../../../../../db'
import { buildAttendanceSchema } from '../../../../../../shared/schemas/event'
import { setAttendance } from '../../../../../services/events'
import { ok, parseBody } from '../../../../../utils/http'

export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event)
  const { status } = await parseBody(event, buildAttendanceSchema())
  return ok(
    await setAttendance(
      useDb(),
      user.id,
      getRouterParam(event, 'id') ?? '',
      getRouterParam(event, 'eventId') ?? '',
      status,
    ),
  )
})

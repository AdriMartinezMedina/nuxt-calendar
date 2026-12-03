import { useDb } from '../../../../db'
import { updateMember } from '../../../../services/calendars'
import { buildMemberUpdateSchema } from '../../../../../shared/schemas/calendar'
import { ok, parseBody } from '../../../../utils/http'

export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event)
  const input = await parseBody(event, buildMemberUpdateSchema())
  await updateMember(
    useDb(),
    user.id,
    getRouterParam(event, 'id') ?? '',
    getRouterParam(event, 'userId') ?? '',
    input,
  )
  return ok(null)
})

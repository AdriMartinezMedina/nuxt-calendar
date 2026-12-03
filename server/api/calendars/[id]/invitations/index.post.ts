import { useDb } from '../../../../db'
import { createInvitation } from '../../../../services/invitations'
import { buildInvitationSchema } from '../../../../../shared/schemas/calendar'
import { ok, parseBody } from '../../../../utils/http'

export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event)
  const input = await parseBody(event, buildInvitationSchema())
  setResponseStatus(event, 201)
  return ok(await createInvitation(useDb(), user.id, getRouterParam(event, 'id') ?? '', input))
})

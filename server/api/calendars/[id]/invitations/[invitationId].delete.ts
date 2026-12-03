import { useDb } from '../../../../db'
import { revokeInvitation } from '../../../../services/invitations'
import { ok } from '../../../../utils/http'

export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event)
  await revokeInvitation(
    useDb(),
    user.id,
    getRouterParam(event, 'id') ?? '',
    getRouterParam(event, 'invitationId') ?? '',
  )
  return ok(null)
})

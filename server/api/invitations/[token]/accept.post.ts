import { useDb } from '../../../db'
import { acceptInvitation } from '../../../services/invitations'
import { ok } from '../../../utils/http'

export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event)
  return ok(await acceptInvitation(useDb(), user, getRouterParam(event, 'token') ?? ''))
})

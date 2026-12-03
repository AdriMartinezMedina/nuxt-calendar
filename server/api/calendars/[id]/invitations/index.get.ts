import { useDb } from '../../../../db'
import { listInvitations } from '../../../../services/invitations'
import { ok } from '../../../../utils/http'

export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event)
  return ok(await listInvitations(useDb(), user.id, getRouterParam(event, 'id') ?? ''))
})

import { useDb } from '../../../db'
import { previewInvitation } from '../../../services/invitations'
import { ok } from '../../../utils/http'

export default defineEventHandler(async (event) => {
  await requireUserSession(event)
  return ok(await previewInvitation(useDb(), getRouterParam(event, 'token') ?? ''))
})

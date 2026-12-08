import { useDb } from '../../db'
import { planAccountDeletion } from '../../services/account'
import { ok } from '../../utils/http'

export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event)
  return ok(await planAccountDeletion(useDb(), user.id))
})

import { useDb } from '../../db'
import { getAccount } from '../../services/account'
import { ok } from '../../utils/http'

export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event)
  return ok(await getAccount(useDb(), user.id))
})

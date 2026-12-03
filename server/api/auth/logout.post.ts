import { ok } from '../../utils/http'

export default defineEventHandler(async (event) => {
  await clearUserSession(event)
  return ok(null)
})

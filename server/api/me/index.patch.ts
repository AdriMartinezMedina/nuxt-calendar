import { useDb } from '../../db'
import { updateProfile } from '../../services/account'
import { buildProfileSchema } from '../../../shared/schemas/account'
import { ok, parseBody } from '../../utils/http'

export default defineEventHandler(async (event) => {
  const session = await requireUserSession(event)
  const input = await parseBody(event, buildProfileSchema())
  const { account, session: user } = await updateProfile(useDb(), session.user.id, input)
  // Se reemplaza (no se fusiona) para que los colores de categoría borrados no sobrevivan.
  await replaceUserSession(event, { ...session, user })
  return ok(account)
})

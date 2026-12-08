import { eq } from 'drizzle-orm'
import { defineNitroPlugin } from 'nitropack/runtime'
import { useDb } from '../db'
import { users } from '../db/schema'
import { isAdminUser } from '../../shared/utils/admin'
import { adminEmails } from '../utils/admin-guard'

/**
 * Cada lectura de la sesión recalcula `isAdmin` desde la base de datos: dar o quitar el rol se
 * refleja en la interfaz sin volver a iniciar sesión. Las rutas /api/admin lo comprueban aparte.
 */
export default defineNitroPlugin(() => {
  sessionHooks.hook('fetch', async (session) => {
    const sessionUser = session.user
    if (!sessionUser?.id) return
    const user = await useDb().query.users.findFirst({
      where: eq(users.id, sessionUser.id),
      columns: { role: true, email: true },
    })
    sessionUser.isAdmin = Boolean(user && isAdminUser(user, adminEmails()))
  })
})

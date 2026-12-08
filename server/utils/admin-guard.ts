import type { H3Event } from 'h3'
import { useRuntimeConfig } from 'nitropack/runtime'
import { useDb } from '../db'
import { requireAdminUser } from '../services/admin'
import { parseAdminEmails } from '../../shared/utils/admin'

/** Emails con acceso de administración fijado por configuración (`NUXT_ADMIN_EMAILS`). */
export function adminEmails(): string[] {
  return parseAdminEmails(useRuntimeConfig().adminEmails)
}

/**
 * Exige sesión y rol de administrador, leído de la base de datos en cada petición (la sesión
 * podría estar desfasada). Un no admin recibe 404: no se revela que el panel existe.
 */
export async function requireAdmin(event: H3Event) {
  const { user } = await requireUserSession(event)
  await requireAdminUser(useDb(), user.id, adminEmails())
  return user
}

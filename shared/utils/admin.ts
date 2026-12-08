import type { UserRole } from '../types/api'

/** Lista de `NUXT_ADMIN_EMAILS` (separada por comas, espacios o saltos de línea), en minúsculas. */
export function parseAdminEmails(value: unknown): string[] {
  if (typeof value !== 'string') return []
  return [
    ...new Set(
      value
        .split(/[\s,;]+/)
        .map((email) => email.trim().toLowerCase())
        .filter((email) => email.includes('@')),
    ),
  ]
}

/** Administrador por su rol en la base de datos o por estar en `NUXT_ADMIN_EMAILS`. */
export function isAdminUser(
  user: { role: UserRole; email: string },
  adminEmails: readonly string[],
): boolean {
  return user.role === 'admin' || adminEmails.includes(user.email.toLowerCase())
}

/** Protección CSRF: una petición con Origin debe proceder del mismo host. */
export function isSameOrigin(origin: string | undefined, host: string | undefined): boolean {
  if (!origin) return true
  if (!host) return false
  try {
    return new URL(origin).host === host
  } catch {
    return false
  }
}

/** Solo permite rutas internas para evitar open redirects. */
export function safeRedirect(target: unknown, fallback = '/calendars'): string {
  if (typeof target !== 'string') return fallback
  if (!target.startsWith('/') || target.startsWith('//') || target.includes('\\')) return fallback
  return target
}

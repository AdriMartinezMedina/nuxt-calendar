import type { H3Event } from 'h3'
import { useDb } from '../../db'
import { findOrCreateOAuthUser } from '../../services/auth'

/** Apple solo envía el nombre la primera vez, como JSON dentro del formulario de vuelta. */
function appleName(user: unknown): string {
  try {
    const parsed = (typeof user === 'string' ? JSON.parse(user) : user) as {
      name?: { firstName?: string; lastName?: string }
    } | null
    return [parsed?.name?.firstName, parsed?.name?.lastName].filter(Boolean).join(' ')
  } catch {
    return ''
  }
}

// Apple vuelve con un POST (response_mode=form_post) desde su dominio: el middleware CSRF lo
// deja pasar solo en esta ruta, y la validación del `state` la hace nuxt-auth-utils.
export default defineOAuthAppleEventHandler({
  config: { scope: ['name', 'email'] },
  async onSuccess(event, { user, payload }) {
    try {
      const sessionUser = await findOrCreateOAuthUser(useDb(), 'apple', {
        providerId: payload.sub,
        email: payload.email ?? '',
        name: appleName(user),
        // Apple lo envía como booleano o como texto "true" según la versión.
        emailVerified: String(payload.email_verified) === 'true',
      })
      await setUserSession(event as unknown as H3Event, { user: sessionUser })
      return sendRedirect(event as unknown as H3Event, '/calendars')
    } catch {
      return sendRedirect(event as unknown as H3Event, '/login?error=oauth_failed')
    }
  },
  onError(event) {
    return sendRedirect(event as unknown as H3Event, '/login?error=oauth_failed')
  },
})

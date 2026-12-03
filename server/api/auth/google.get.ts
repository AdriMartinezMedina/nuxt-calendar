import type { H3Event } from 'h3'
import { useDb } from '../../db'
import { findOrCreateGoogleUser } from '../../services/auth'

export default defineOAuthGoogleEventHandler({
  config: { scope: ['openid', 'email', 'profile'] },
  async onSuccess(event, { user }) {
    try {
      const sessionUser = await findOrCreateGoogleUser(useDb(), {
        googleId: user.sub,
        email: user.email,
        name: user.name,
        emailVerified: Boolean(user.email_verified),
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

import { getRequestIP, type H3Event } from 'h3'
import { useRuntimeConfig } from 'nitropack/runtime'
import { httpError } from '../services/errors'
import { createRateLimiter, type RateLimiter } from './rate-limit'

const WINDOW_MS = 15 * 60 * 1000
let limiter: RateLimiter | undefined

/** Limita intentos de autenticación por IP y acción. */
export function enforceAuthRateLimit(event: H3Event, action: 'login' | 'register' | 'account') {
  limiter ??= createRateLimiter({
    limit: useRuntimeConfig().authRateLimit as number,
    windowMs: WINDOW_MS,
  })
  // Detrás de un proxy de confianza (Vercel, nginx) la IP real llega en X-Forwarded-For
  const trustProxy = Boolean(useRuntimeConfig().trustProxy)
  const ip = getRequestIP(event, { xForwardedFor: trustProxy }) ?? 'unknown'
  if (!limiter.hit(`${action}:${ip}`)) {
    throw httpError(429, 'rate_limited', 'Too many attempts')
  }
}

import { getRequestIP, type H3Event } from 'h3'
import { useRuntimeConfig } from 'nitropack/runtime'
import { httpError } from '../services/errors'
import { createRateLimiter, type RateLimiter } from './rate-limit'

const WINDOW_MS = 15 * 60 * 1000
let limiter: RateLimiter | undefined

/** Limita intentos de autenticación por IP y acción. */
export function enforceAuthRateLimit(event: H3Event, action: 'login' | 'register') {
  limiter ??= createRateLimiter({
    limit: useRuntimeConfig().authRateLimit as number,
    windowMs: WINDOW_MS,
  })
  const ip = getRequestIP(event, { xForwardedFor: false }) ?? 'unknown'
  if (!limiter.hit(`${action}:${ip}`)) {
    throw httpError(429, 'rate_limited', 'Too many attempts')
  }
}

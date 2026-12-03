import { z } from 'zod'
import {
  FREE_SLOTS_DEFAULT_LIMIT,
  FREE_SLOTS_DEFAULT_WINDOW,
  FREE_SLOTS_MAX_DAYS,
  FREE_SLOTS_MAX_DURATION,
  FREE_SLOTS_MAX_LIMIT,
  FREE_SLOTS_MIN_DURATION,
} from '../constants'
import { isValidTimezone } from '../utils/event-time'
import { daysBetween, isIsoDate, TIME_RE } from '../utils/shifts'

const optional = (value: unknown) => (value === '' || value === undefined ? undefined : value)

const integer = (min: number, max: number, fallback?: number) =>
  z.preprocess(
    optional,
    z.coerce
      .number()
      .int()
      .min(min)
      .max(max)
      .optional()
      .transform((value) => value ?? fallback),
  )

/** Parámetros de `GET /api/calendars/:id/free-slots`. `members` es una lista de ids separados por comas. */
export const freeSlotsQuerySchema = z
  .object({
    from: z.string().refine(isIsoDate),
    to: z.string().refine(isIsoDate),
    duration: z.coerce.number().int().min(FREE_SLOTS_MIN_DURATION).max(FREE_SLOTS_MAX_DURATION),
    members: z.preprocess(
      optional,
      z
        .string()
        .transform((value) => [
          ...new Set(
            value
              .split(',')
              .map((id) => id.trim())
              .filter(Boolean),
          ),
        ])
        .pipe(z.array(z.string().uuid()).min(1).max(100))
        .optional(),
    ),
    windowStart: z.preprocess(
      optional,
      z.string().regex(TIME_RE).default(FREE_SLOTS_DEFAULT_WINDOW.start),
    ),
    windowEnd: z.preprocess(
      optional,
      z.string().regex(TIME_RE).default(FREE_SLOTS_DEFAULT_WINDOW.end),
    ),
    limit: integer(1, FREE_SLOTS_MAX_LIMIT, FREE_SLOTS_DEFAULT_LIMIT),
    tz: z.preprocess(optional, z.string().refine(isValidTimezone).optional()),
  })
  .refine(
    (value) => {
      const days = daysBetween(value.from, value.to)
      return days >= 0 && days < FREE_SLOTS_MAX_DAYS
    },
    { path: ['to'] },
  )
  .refine((value) => value.windowEnd > value.windowStart, { path: ['windowEnd'] })

export type FreeSlotsQueryInput = z.infer<typeof freeSlotsQuerySchema>

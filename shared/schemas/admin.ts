import { z } from 'zod'
import { ADMIN_EVENTS_DEFAULT_LIMIT, ADMIN_EVENTS_MAX_LIMIT, USER_ROLES } from '../constants'

export const adminUserRoleSchema = z.object({ role: z.enum(USER_ROLES) })
export type AdminUserRoleInput = z.infer<typeof adminUserRoleSchema>

/** `?q=&calendarId=&when=upcoming|past|all&limit=&offset=` del listado de eventos. */
export const adminEventsQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  calendarId: z.string().uuid().optional(),
  when: z.enum(['upcoming', 'past', 'all']).default('upcoming'),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(ADMIN_EVENTS_MAX_LIMIT)
    .default(ADMIN_EVENTS_DEFAULT_LIMIT),
  offset: z.coerce.number().int().min(0).max(100_000).default(0),
})
export type AdminEventsQuery = z.infer<typeof adminEventsQuerySchema>

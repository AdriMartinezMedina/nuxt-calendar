import { z } from 'zod'
import { CALENDAR_ROLES, INVITE_ROLES } from '../constants'
import type { Translate } from './auth'

const identity: Translate = (key) => key
const hexColor = /^#[0-9a-fA-F]{6}$/

export const buildCalendarSchema = (t: Translate = identity) =>
  z.object({
    name: z.string().trim().min(1, t('validation.required')).max(80, t('validation.too_long')),
    description: z
      .string()
      .trim()
      .max(500, t('validation.too_long'))
      .optional()
      .transform((value) => value || undefined),
  })

export const buildMemberUpdateSchema = (t: Translate = identity) =>
  z
    .object({
      role: z.enum(CALENDAR_ROLES).optional(),
      color: z.string().regex(hexColor, t('validation.color')).optional(),
    })
    .refine((value) => value.role !== undefined || value.color !== undefined, {
      message: t('validation.required'),
    })

export const buildInvitationSchema = (t: Translate = identity) =>
  z.object({
    role: z.enum(INVITE_ROLES),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .pipe(z.email(t('validation.email')).or(z.literal('')))
      .optional()
      .transform((value) => value || undefined),
  })

export type CalendarInput = z.infer<ReturnType<typeof buildCalendarSchema>>
export type MemberUpdateInput = z.infer<ReturnType<typeof buildMemberUpdateSchema>>
export type InvitationInput = z.infer<ReturnType<typeof buildInvitationSchema>>

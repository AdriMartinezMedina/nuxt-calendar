import { z } from 'zod'
import {
  ATTENDANCE_STATUSES,
  EVENT_CATEGORIES,
  RECURRENCE_FREQUENCIES,
  RECURRENCE_SCOPES,
} from '../constants'
import { DATETIME_RE, DATE_RE, isValidTimezone, resolveEventTimes } from '../utils/event-time'
import type { Translate } from './auth'

const identity: Translate = (key) => key
const hexColor = /^#[0-9a-fA-F]{6}$/

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .optional()
    .transform((value) => value || undefined)

export const buildRecurrenceSchema = (t: Translate = identity) =>
  z
    .object({
      freq: z.enum(RECURRENCE_FREQUENCIES),
      interval: z.number().int().min(1, t('validation.interval')).max(99, t('validation.interval')),
      weekdays: z.array(z.number().int().min(0).max(6)).max(7).optional(),
      until: z.string().regex(DATE_RE, t('validation.datetime')).optional(),
      count: z
        .number()
        .int()
        .min(1, t('validation.count'))
        .max(500, t('validation.count'))
        .optional(),
    })
    .refine((value) => value.until === undefined || value.count === undefined, {
      message: t('validation.recurrence_end'),
      path: ['until'],
    })

export const buildEventSchema = (t: Translate = identity) =>
  z
    .object({
      title: z.string().trim().min(1, t('validation.required')).max(120, t('validation.too_long')),
      description: optionalText(2000, t('validation.too_long')),
      location: optionalText(200, t('validation.too_long')),
      allDay: z.boolean().default(false),
      start: z.string(),
      end: z.string(),
      timezone: z.string().refine(isValidTimezone, t('validation.timezone')),
      color: z
        .string()
        .regex(hexColor, t('validation.color'))
        .nullish()
        .transform((value) => value ?? null),
      category: z.enum(EVENT_CATEGORIES).default('other'),
      private: z.boolean().default(false),
      recurrence: buildRecurrenceSchema(t)
        .nullish()
        .transform((value) => value ?? null),
    })
    .superRefine((value, ctx) => {
      const pattern = value.allDay ? DATE_RE : DATETIME_RE
      let valid = true
      for (const field of ['start', 'end'] as const) {
        if (!pattern.test(value[field]) || Number.isNaN(Date.parse(value[field]))) {
          valid = false
          ctx.addIssue({ code: 'custom', path: [field], message: t('validation.datetime') })
        }
      }
      if (!valid || !isValidTimezone(value.timezone)) return
      const { startsAt, endsAt } = resolveEventTimes(value)
      if (endsAt <= startsAt) {
        ctx.addIssue({ code: 'custom', path: ['end'], message: t('validation.end_after_start') })
      }
      if (value.recurrence?.until && value.recurrence.until < value.start.slice(0, 10)) {
        ctx.addIssue({
          code: 'custom',
          path: ['recurrence', 'until'],
          message: t('validation.until_after_start'),
        })
      }
    })

export const scopeSchema = z.enum(RECURRENCE_SCOPES).default('all')

export const buildAttendanceSchema = () => z.object({ status: z.enum(ATTENDANCE_STATUSES) })

export type EventInput = z.infer<ReturnType<typeof buildEventSchema>>
export type EventFormInput = z.input<ReturnType<typeof buildEventSchema>>

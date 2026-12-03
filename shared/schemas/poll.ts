import { z } from 'zod'
import { POLL_MAX_OPTIONS, POLL_MIN_OPTIONS, POLL_VOTES } from '../constants'
import { isValidTimezone } from '../utils/event-time'
import type { Translate } from './auth'

const identity: Translate = (key) => key

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .nullish()
    .transform((value) => value || null)

const title = (t: Translate) =>
  z.string().trim().min(1, t('validation.required')).max(120, t('validation.too_long'))
const instant = (t: Translate) =>
  z.string().datetime({ offset: true, message: t('validation.datetime') })
const closesAt = (t: Translate) =>
  instant(t)
    .nullish()
    .transform((value) => value ?? null)

export const buildPollSchema = (t: Translate = identity) =>
  z
    .object({
      title: title(t),
      description: optionalText(2000, t('validation.too_long')),
      location: optionalText(200, t('validation.too_long')),
      timezone: z.string().refine(isValidTimezone, t('validation.timezone')),
      closesAt: closesAt(t),
      options: z
        .array(z.object({ startsAt: instant(t), endsAt: instant(t) }))
        .min(POLL_MIN_OPTIONS, t('validation.poll_options'))
        .max(POLL_MAX_OPTIONS, t('validation.poll_options')),
    })
    .superRefine((value, ctx) => {
      const now = Date.now()
      const seen = new Set<string>()
      value.options.forEach((option, index) => {
        const start = Date.parse(option.startsAt)
        const end = Date.parse(option.endsAt)
        if (Number.isNaN(start) || Number.isNaN(end)) return
        const path = ['options', index, 'startsAt']
        if (end <= start) {
          ctx.addIssue({
            code: 'custom',
            path: ['options', index, 'endsAt'],
            message: t('validation.end_after_start'),
          })
        }
        if (start <= now)
          ctx.addIssue({ code: 'custom', path, message: t('validation.poll_future') })
        const key = `${start}|${end}`
        if (seen.has(key))
          ctx.addIssue({ code: 'custom', path, message: t('validation.poll_duplicate') })
        seen.add(key)
      })
    })

export const buildPollUpdateSchema = (t: Translate = identity) =>
  z
    .object({
      title: title(t).optional(),
      description: optionalText(2000, t('validation.too_long')).optional(),
      location: optionalText(200, t('validation.too_long')).optional(),
      closesAt: closesAt(t).optional(),
      status: z.literal('cancelled').optional(),
    })
    .refine((value) => Object.values(value).some((field) => field !== undefined), {
      message: t('validation.required'),
    })

export const buildVotesSchema = () =>
  z.object({
    votes: z
      .array(z.object({ optionId: z.string().uuid(), vote: z.enum(POLL_VOTES) }))
      .min(1)
      .max(POLL_MAX_OPTIONS),
  })

export const buildConfirmPollSchema = () => z.object({ optionId: z.string().uuid() })

export type PollInput = z.infer<ReturnType<typeof buildPollSchema>>
export type PollUpdateInput = z.infer<ReturnType<typeof buildPollUpdateSchema>>
export type VotesInput = z.infer<ReturnType<typeof buildVotesSchema>>

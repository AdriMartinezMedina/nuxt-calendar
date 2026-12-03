import { z } from 'zod'
import { AVAILABILITY_MAX_DAYS, AVAILABILITY_NOTE_MAX, AVAILABILITY_STATUSES } from '../constants'
import type { Translate } from './auth'

const identity: Translate = (key) => key
const DAY_MS = 24 * 60 * 60 * 1000

export const buildAvailabilitySchema = (t: Translate = identity) =>
  z
    .object({
      status: z.enum(AVAILABILITY_STATUSES),
      startsAt: z.string().datetime({ offset: true, message: t('validation.datetime') }),
      endsAt: z.string().datetime({ offset: true, message: t('validation.datetime') }),
      note: z
        .string()
        .trim()
        .max(AVAILABILITY_NOTE_MAX, t('validation.too_long'))
        .nullish()
        .transform((value) => value || null),
    })
    .refine((value) => Date.parse(value.endsAt) > Date.parse(value.startsAt), {
      message: t('validation.end_after_start'),
      path: ['endsAt'],
    })
    .refine(
      (value) =>
        Date.parse(value.endsAt) - Date.parse(value.startsAt) <= AVAILABILITY_MAX_DAYS * DAY_MS,
      {
        message: t('validation.availability_duration'),
        path: ['endsAt'],
      },
    )

export type AvailabilityInput = z.infer<ReturnType<typeof buildAvailabilitySchema>>

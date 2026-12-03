import { z } from 'zod'
import { MAX_SHIFT_BATCH } from '../constants'
import { isIsoDate, TIME_RE } from '../utils/shifts'
import type { Translate } from './auth'

const identity: Translate = (key) => key
const hexColor = /^#[0-9a-fA-F]{6}$/
const CODE_RE = /^[\p{L}][\p{L}\p{N}]{0,2}$/u

const time = (message: string) =>
  z
    .string()
    .regex(TIME_RE, message)
    .nullish()
    .transform((value) => value ?? null)

export const buildShiftTemplateSchema = (t: Translate = identity) =>
  z
    .object({
      name: z.string().trim().min(1, t('validation.required')).max(30, t('validation.too_long')),
      code: z.string().trim().regex(CODE_RE, t('validation.shift_code')),
      color: z.string().regex(hexColor, t('validation.color')),
      startTime: time(t('validation.shift_times')),
      endTime: time(t('validation.shift_times')),
      blocksTime: z.boolean().default(true),
    })
    .refine((value) => (value.startTime === null) === (value.endTime === null), {
      message: t('validation.shift_times'),
      path: ['endTime'],
    })

export type ShiftTemplateInput = z.infer<ReturnType<typeof buildShiftTemplateSchema>>

export const buildShiftBatchSchema = (t: Translate = identity) =>
  z.object({
    userId: z.string().uuid(),
    assignments: z
      .array(
        z.object({
          date: z.string().refine(isIsoDate, t('validation.datetime')),
          templateId: z.string().uuid().nullable(),
        }),
      )
      .min(1)
      .max(MAX_SHIFT_BATCH),
  })

export type ShiftBatchInput = z.infer<ReturnType<typeof buildShiftBatchSchema>>

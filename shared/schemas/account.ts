import { z } from 'zod'
import {
  ACCENT_COLORS,
  DELETE_ACCOUNT_CONFIRM_MAX,
  EVENT_CATEGORIES,
  EVENT_COLOR_MODES,
  PASSWORD_MIN_LENGTH,
  SURFACE_TONES,
} from '../constants'
import { VIEW_MODES } from '../utils/calendar-view'
import type { Translate } from './auth'

const identity: Translate = (key) => key
const hexColor = /^#[0-9a-f]{6}$/i

/** Zona IANA válida para `Intl` (p. ej. `Europe/Madrid`). */
export function isValidTimezone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value })
    return true
  } catch {
    return false
  }
}

export const buildPreferencesSchema = (t: Translate = identity) =>
  z
    .object({
      accent: z.enum(ACCENT_COLORS),
      surface: z.enum(SURFACE_TONES),
      surfaceColor: z.string().regex(hexColor, t('validation.color')).nullable(),
      weekStart: z.union([z.literal(0), z.literal(1)]),
      defaultView: z.enum(VIEW_MODES),
      eventColorMode: z.enum(EVENT_COLOR_MODES),
      categoryColors: z.partialRecord(
        z.enum(EVENT_CATEGORIES),
        z.string().regex(hexColor, t('validation.color')),
      ),
    })
    .partial()

export const buildProfileSchema = (t: Translate = identity) =>
  z
    .object({
      name: z.string().trim().min(1, t('validation.required')).max(80, t('validation.too_long')),
      timezone: z
        .string()
        .max(64, t('validation.too_long'))
        .refine(isValidTimezone, t('validation.timezone')),
      preferences: buildPreferencesSchema(t),
    })
    .partial()

export const buildPasswordSchema = (t: Translate = identity) =>
  z.object({
    /** Obligatoria si la cuenta ya tiene contraseña; las cuentas solo de Google/Apple la crean. */
    currentPassword: z.string().max(128, t('validation.too_long')).optional(),
    newPassword: z
      .string()
      .min(PASSWORD_MIN_LENGTH, t('validation.password_min'))
      .max(128, t('validation.too_long')),
  })

export const buildDeleteAccountSchema = (t: Translate = identity) =>
  z.object({
    /** El usuario escribe su email para confirmar. */
    confirm: z.string().trim().toLowerCase().min(1, t('validation.required')).max(DELETE_ACCOUNT_CONFIRM_MAX),
  })

export type ProfileInput = z.infer<ReturnType<typeof buildProfileSchema>>
export type PasswordInput = z.infer<ReturnType<typeof buildPasswordSchema>>

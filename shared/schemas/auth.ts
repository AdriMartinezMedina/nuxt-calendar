import { z } from 'zod'
import { PASSWORD_MIN_LENGTH } from '../constants'

// Los mensajes son claves i18n; en cliente se pasa `t` para traducirlas.
export type Translate = (key: string) => string
const identity: Translate = (key) => key

export const buildRegisterSchema = (t: Translate = identity) =>
  z.object({
    name: z.string().trim().min(1, t('validation.required')).max(80, t('validation.too_long')),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .max(254, t('validation.too_long'))
      .pipe(z.email(t('validation.email'))),
    password: z
      .string()
      .min(PASSWORD_MIN_LENGTH, t('validation.password_min'))
      .max(128, t('validation.too_long')),
  })

export const buildLoginSchema = (t: Translate = identity) =>
  z.object({
    email: z
      .string()
      .trim()
      .toLowerCase()
      .pipe(z.email(t('validation.email'))),
    password: z.string().min(1, t('validation.required')).max(128, t('validation.too_long')),
  })

export type RegisterInput = z.infer<ReturnType<typeof buildRegisterSchema>>
export type LoginInput = z.infer<ReturnType<typeof buildLoginSchema>>

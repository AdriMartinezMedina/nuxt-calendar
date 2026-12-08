import { createError } from 'h3'

export type ErrorCode =
  | 'validation_error'
  | 'unauthorized'
  | 'forbidden'
  | 'forbidden_origin'
  | 'rate_limited'
  | 'invalid_credentials'
  | 'email_taken'
  | 'email_not_verified'
  | 'calendar_not_found'
  | 'member_not_found'
  | 'invitation_not_found'
  | 'invitation_email_mismatch'
  | 'last_owner'
  | 'color_taken'
  | 'event_not_found'
  | 'event_private'
  | 'invalid_range'
  | 'invalid_occurrence'
  | 'shift_not_found'
  | 'shift_code_taken'
  | 'shift_limit'
  | 'invalid_cursor'
  | 'availability_not_found'
  | 'availability_limit'
  | 'invalid_free_slots'
  | 'poll_not_found'
  | 'poll_not_open'
  | 'poll_closed'
  | 'poll_invalid_option'
  | 'invalid_password'
  | 'confirmation_mismatch'

// statusMessage va en cabeceras HTTP: texto ASCII; el cliente traduce por `data.code`.
export function httpError(statusCode: number, code: ErrorCode, message: string) {
  return createError({ statusCode, statusMessage: message, data: { code } })
}

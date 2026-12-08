import { defineEventHandler, getMethod, getRequestHeader } from 'h3'
import { httpError } from '../services/errors'
import { isSameOrigin } from '../../shared/utils/security'

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])
/** Retornos OAuth por POST desde el proveedor (Apple usa form_post); los protege el `state`. */
const OAUTH_CALLBACKS = new Set(['/api/auth/apple'])

export default defineEventHandler((event) => {
  if (!event.path.startsWith('/api/') || SAFE_METHODS.has(getMethod(event))) return
  if (OAUTH_CALLBACKS.has(event.path.split('?')[0]!)) return
  if (!isSameOrigin(getRequestHeader(event, 'origin'), getRequestHeader(event, 'host'))) {
    throw httpError(403, 'forbidden_origin', 'Cross-origin request blocked')
  }
})

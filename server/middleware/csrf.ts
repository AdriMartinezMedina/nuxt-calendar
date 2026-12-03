import { defineEventHandler, getMethod, getRequestHeader } from 'h3'
import { httpError } from '../services/errors'
import { isSameOrigin } from '../../shared/utils/security'

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

export default defineEventHandler((event) => {
  if (!event.path.startsWith('/api/') || SAFE_METHODS.has(getMethod(event))) return
  if (!isSameOrigin(getRequestHeader(event, 'origin'), getRequestHeader(event, 'host'))) {
    throw httpError(403, 'forbidden_origin', 'Cross-origin request blocked')
  }
})

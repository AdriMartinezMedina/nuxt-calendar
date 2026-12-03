import { useDb } from '../../../../db'
import { buildAvailabilitySchema } from '../../../../../shared/schemas/availability'
import { setAvailability } from '../../../../services/availability'
import { ok, parseBody } from '../../../../utils/http'

export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event)
  const input = await parseBody(event, buildAvailabilitySchema())
  const block = await setAvailability(useDb(), user.id, getRouterParam(event, 'id') ?? '', input)
  setResponseStatus(event, 201)
  return ok(block)
})

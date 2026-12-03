import { useDb } from '../../../../db'
import { listAvailability, parseInstantRange } from '../../../../services/availability'
import { ok } from '../../../../utils/http'

export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event)
  const query = getQuery(event)
  const range = parseInstantRange(query.from, query.to)
  return ok(await listAvailability(useDb(), user.id, getRouterParam(event, 'id') ?? '', range))
})

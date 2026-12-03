import { useDb } from '../../../../db'
import { listAssignments, parseDateRange } from '../../../../services/shifts'
import { ok } from '../../../../utils/http'

export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event)
  const query = getQuery(event)
  const range = parseDateRange(query.from, query.to)
  return ok(await listAssignments(useDb(), user.id, getRouterParam(event, 'id') ?? '', range))
})

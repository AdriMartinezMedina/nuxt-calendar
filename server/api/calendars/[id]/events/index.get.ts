import { useDb } from '../../../../db'
import { listEvents, parseRange } from '../../../../services/events'
import { ok } from '../../../../utils/http'

export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event)
  const query = getQuery(event)
  const range = parseRange(query.from, query.to)
  const memberId = typeof query.member === 'string' ? query.member : undefined
  return ok(
    await listEvents(useDb(), user.id, getRouterParam(event, 'id') ?? '', { ...range, memberId }),
  )
})

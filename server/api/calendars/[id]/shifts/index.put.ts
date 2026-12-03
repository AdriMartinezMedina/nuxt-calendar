import { useDb } from '../../../../db'
import { buildShiftBatchSchema } from '../../../../../shared/schemas/shift'
import { setAssignments } from '../../../../services/shifts'
import { ok, parseBody } from '../../../../utils/http'

export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event)
  const input = await parseBody(event, buildShiftBatchSchema())
  return ok(await setAssignments(useDb(), user.id, getRouterParam(event, 'id') ?? '', input))
})

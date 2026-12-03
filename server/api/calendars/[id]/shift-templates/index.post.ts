import { useDb } from '../../../../db'
import { buildShiftTemplateSchema } from '../../../../../shared/schemas/shift'
import { createTemplate } from '../../../../services/shifts'
import { ok, parseBody } from '../../../../utils/http'

export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event)
  const input = await parseBody(event, buildShiftTemplateSchema())
  setResponseStatus(event, 201)
  return ok(await createTemplate(useDb(), user.id, getRouterParam(event, 'id') ?? '', input))
})

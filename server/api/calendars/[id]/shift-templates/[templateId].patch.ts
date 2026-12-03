import { useDb } from '../../../../db'
import { buildShiftTemplateSchema } from '../../../../../shared/schemas/shift'
import { updateTemplate } from '../../../../services/shifts'
import { ok, parseBody } from '../../../../utils/http'

export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event)
  const input = await parseBody(event, buildShiftTemplateSchema())
  return ok(
    await updateTemplate(
      useDb(),
      user.id,
      getRouterParam(event, 'id') ?? '',
      getRouterParam(event, 'templateId') ?? '',
      input,
    ),
  )
})

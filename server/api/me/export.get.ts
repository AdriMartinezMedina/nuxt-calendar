import { useDb } from '../../db'
import { exportAccount } from '../../services/account'

export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event)
  const data = await exportAccount(useDb(), user.id)
  const day = data.exportedAt.slice(0, 10)
  setResponseHeader(event, 'Content-Disposition', `attachment; filename="nuxt-calendar-${day}.json"`)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  return data
})

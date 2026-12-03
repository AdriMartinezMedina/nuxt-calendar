import { defineNitroPlugin } from 'nitropack/runtime'
import { useDb } from '../db'
import { runMigrations } from '../db/run-migrations'

export default defineNitroPlugin(async () => {
  await runMigrations(useDb())
})

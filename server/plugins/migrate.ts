import { defineNitroPlugin } from 'nitropack/runtime'
import { useDb } from '../db'
import { setDbReady } from '../db/ready'
import { runMigrations } from '../db/run-migrations'

export default defineNitroPlugin(async () => {
  const migrated = runMigrations(useDb())
  setDbReady(migrated)
  await migrated
})

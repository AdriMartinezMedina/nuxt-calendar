import { defineNitroPlugin } from 'nitropack/runtime'
import { useDb } from '../db'
import { setDbReady } from '../db/ready'
import { runMigrations } from '../db/run-migrations'

export default defineNitroPlugin(async () => {
  // En Vercel las migraciones se aplican en el build (buildCommand de vercel.json): así cada arranque
  // en frío de una función se ahorra abrir la conexión directa y tomar el cerrojo de migraciones.
  if (process.env.VERCEL) return
  const migrated = runMigrations(useDb())
  setDbReady(migrated)
  await migrated
})

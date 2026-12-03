import { defineEventHandler } from 'h3'
import { whenDbReady } from '../db/ready'

/** Retiene las peticiones a la API hasta que las migraciones del arranque han terminado. */
export default defineEventHandler(async (event) => {
  if (event.path.startsWith('/api/')) await whenDbReady()
})

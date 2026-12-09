import { mkdirSync } from 'node:fs'
import { drizzle as drizzlePglite } from 'drizzle-orm/pglite'
import { drizzle as drizzlePostgres } from 'drizzle-orm/postgres-js'
import { PGlite } from '@electric-sql/pglite'
import postgres from 'postgres'
import * as schema from './schema'

export type Db = ReturnType<typeof drizzlePglite<typeof schema>>

// Sin DATABASE_URL se usa PGlite embebido; con URL, Postgres real (mismo esquema y API).
export function createDb(
  url = process.env.DATABASE_URL,
  // En Vercel solo /tmp es escribible
  dataDir = process.env.PGLITE_DIR ?? (process.env.VERCEL ? '/tmp/pglite' : '.data/pglite'),
): Db {
  if (url) {
    // A través de un pooler en modo transacción (Neon: host "-pooler") no se usan sentencias preparadas con nombre.
    const pooled = new URL(url).hostname.includes('-pooler')
    const client = postgres(url, {
      max: 5,
      prepare: !pooled,
      // Si Neon no responde, fallar en 10 s (por defecto 30) para que la app muestre el error y se pueda reintentar.
      connect_timeout: 10,
      // Cerrar pronto las conexiones sin uso: Vercel congela la función entre peticiones y una conexión que se
      // queda abierta durante la pausa puede estar rota al volver.
      idle_timeout: 5,
    })
    return drizzlePostgres(client, { schema }) as unknown as Db
  }
  mkdirSync(dataDir, { recursive: true })
  return drizzlePglite(new PGlite(dataDir), { schema })
}

let instance: Db | undefined
export function useDb(): Db {
  return (instance ??= createDb())
}

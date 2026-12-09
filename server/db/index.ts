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
    return drizzlePostgres(postgres(url, { max: 5, prepare: !pooled }), { schema }) as unknown as Db
  }
  mkdirSync(dataDir, { recursive: true })
  return drizzlePglite(new PGlite(dataDir), { schema })
}

let instance: Db | undefined
export function useDb(): Db {
  return (instance ??= createDb())
}

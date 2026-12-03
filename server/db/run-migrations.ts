import { drizzle as drizzlePostgres } from 'drizzle-orm/postgres-js'
import { migrate as migratePglite } from 'drizzle-orm/pglite/migrator'
import { migrate as migratePostgres } from 'drizzle-orm/postgres-js/migrator'
import postgres from 'postgres'
import type { Db } from './index'

const migrationsFolder = 'server/db/migrations'
/** Clave arbitraria y fija del cerrojo de migraciones (pg_advisory_lock). */
const MIGRATION_LOCK = 724_310_001

/**
 * Aplica las migraciones pendientes. En Postgres, con un cerrojo de sesión para que varias instancias que arrancan
 * a la vez (Vercel) no las apliquen en paralelo, y por conexión directa (`DATABASE_URL_UNPOOLED`, la que da Neon)
 * porque el cerrojo de sesión no sirve a través de un pooler en modo transacción.
 */
export async function runMigrations(
  db: Db,
  url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL,
) {
  if (!url) return migratePglite(db, { migrationsFolder })
  const sql = postgres(url, { max: 1, onnotice: () => {} })
  try {
    await sql`select pg_advisory_lock(${MIGRATION_LOCK})`
    await migratePostgres(drizzlePostgres(sql), { migrationsFolder })
  } finally {
    await sql`select pg_advisory_unlock(${MIGRATION_LOCK})`.catch(() => {})
    await sql.end()
  }
}

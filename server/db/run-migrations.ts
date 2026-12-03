import { migrate as migratePglite } from 'drizzle-orm/pglite/migrator'
import { migrate as migratePostgres } from 'drizzle-orm/postgres-js/migrator'
import type { Db } from './index'

const migrationsFolder = 'server/db/migrations'

export async function runMigrations(db: Db, url = process.env.DATABASE_URL) {
  if (url) await migratePostgres(db as never, { migrationsFolder })
  else await migratePglite(db, { migrationsFolder })
}

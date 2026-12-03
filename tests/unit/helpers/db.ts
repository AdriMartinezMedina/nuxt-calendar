import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import * as schema from '../../../server/db/schema'
import type { Db } from '../../../server/db'
import { registerUser } from '../../../server/services/auth'

export async function createTestDb(): Promise<Db> {
  const db = drizzle(new PGlite(), { schema })
  await migrate(db, { migrationsFolder: 'server/db/migrations' })
  return db
}

let counter = 0
export async function createUser(db: Db, name = 'User') {
  counter += 1
  return registerUser(db, {
    name: `${name} ${counter}`,
    email: `user${counter}-${name.toLowerCase()}@example.com`,
    password: 'password123',
  })
}

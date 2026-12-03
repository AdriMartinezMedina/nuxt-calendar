import { describe, expect, it } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import { users } from '../../server/db/schema'

describe('base de datos (PGlite en memoria)', () => {
  it('aplica migraciones e inserta/lee usuarios', async () => {
    const db = drizzle(new PGlite())
    await migrate(db, { migrationsFolder: 'server/db/migrations' })
    await db.insert(users).values({ email: 'a@b.c', name: 'A' })
    const rows = await db.select().from(users)
    expect(rows).toHaveLength(1)
    expect(rows[0]?.timezone).toBe('Europe/Madrid')
  })
})

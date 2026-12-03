import { createDb } from './index'
import { users } from './schema'

const db = createDb()
await db
  .insert(users)
  .values([
    { email: 'ana@example.com', name: 'Ana' },
    { email: 'luis@example.com', name: 'Luis' },
  ])
  .onConflictDoNothing()
console.log('Seed aplicado')
process.exit(0)

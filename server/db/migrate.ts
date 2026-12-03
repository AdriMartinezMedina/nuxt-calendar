import { createDb } from './index'
import { runMigrations } from './run-migrations'

await runMigrations(createDb())
console.log('Migraciones aplicadas')
process.exit(0)

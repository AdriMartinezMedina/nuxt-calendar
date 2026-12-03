import { rmSync } from 'node:fs'

rmSync('.data/pglite-e2e', { recursive: true, force: true })

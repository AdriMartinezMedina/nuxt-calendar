import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { sql } from 'drizzle-orm'
import { createError, defineEventHandler, getRequestHeader } from 'h3'
import { useDb } from '../../db'
import { ok } from '../../utils/http'

// Reinicio diario de la demo pública (.github/workflows/demo-reset.yml): vacía las tablas de la app (no el registro
// de migraciones, que vive en el esquema "drizzle") y vuelve a cargar los datos con scripts/seed-demo.mjs.
// Desactivado (404) si no hay DEMO_RESET_TOKEN.

async function wipe() {
  const db = useDb()
  const rows = (await db.execute(
    sql`select tablename from pg_tables where schemaname = 'public'`,
  )) as unknown as { rows?: { tablename: string }[] } & { tablename: string }[]
  // PGlite devuelve { rows }, postgres-js un array
  const tables = (rows.rows ?? rows).map((r) => `"public"."${r.tablename}"`)
  if (tables.length)
    await db.execute(sql.raw(`truncate ${tables.join(', ')} restart identity cascade`))
}

function seed(): Promise<void> {
  const base = `http://127.0.0.1:${process.env.PORT || 3000}`
  return new Promise((resolve, reject) => {
    const child = spawn('node', ['scripts/seed-demo.mjs', base], { stdio: 'inherit' })
    child.on('error', reject)
    child.on('exit', (code) =>
      code === 0 ? resolve() : reject(new Error(`seed exited with ${code}`)),
    )
  })
}

export default defineEventHandler(async (event) => {
  const token = process.env.DEMO_RESET_TOKEN
  const given = getRequestHeader(event, 'x-demo-reset-token') ?? ''
  const h = (s: string) => createHash('sha256').update(s).digest('hex')
  if (!token || h(given) !== h(token))
    throw createError({ statusCode: 404, statusMessage: 'Not found' })
  await wipe()
  await seed()
  return ok({ resetAt: new Date().toISOString() })
})

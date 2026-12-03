// Arranque de la demo pública (Dockerfile.vercel): levanta el servidor compilado sobre PGlite en
// /tmp y, cuando responde, carga los datos de demostración con scripts/seed-demo.mjs.
// No usar en producción: la BD es efímera y se pierde al reiniciar el contenedor.
import { spawn } from 'node:child_process'

const port = process.env.PORT || '3000'
const base = `http://127.0.0.1:${port}`

const server = spawn('node', ['.output/server/index.mjs'], { stdio: 'inherit', env: process.env })
server.on('exit', (code) => process.exit(code ?? 1))
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => server.kill(sig))

for (let i = 0; i < 150; i++) {
  try {
    await fetch(`${base}/login`)
    break
  } catch {
    await new Promise((r) => setTimeout(r, 200))
  }
}
spawn('node', ['scripts/seed-demo.mjs', base], { stdio: 'inherit' })

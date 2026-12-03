// Datos de demostración a través de la API real: dos usuarios, un calendario compartido,
// turnos, eventos (uno recurrente y uno privado) y un plan con votación.
// Uso: node scripts/seed-demo.mjs [URL]   (por defecto http://localhost:3000; el servidor debe estar en marcha)
// Idempotente: si la cuenta de demo ya existe, no hace nada.
const BASE = (process.argv[2] || process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '')
const DEMO_PASSWORD = 'demo-calendar'
const TZ = 'Europe/Madrid'

async function api(path, { method = 'GET', body, cookie } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      // La protección CSRF exige que Origin coincida con Host
      origin: BASE,
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(cookie ? { cookie } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const json = await res.json().catch(() => ({}))
  if (res.status >= 300)
    throw new Error(`${method} ${path} -> ${res.status} ${JSON.stringify(json)}`)
  const cookie2 = res.headers.get('set-cookie')?.split(';')[0]
  return { json, cookie: cookie2 }
}

async function account(name, email) {
  const r = await api('/api/auth/register', {
    method: 'POST',
    body: { name, email, password: DEMO_PASSWORD },
  })
  return { cookie: r.cookie, id: r.json.data.id }
}

const pad = (n) => String(n).padStart(2, '0')
/** Fecha local (YYYY-MM-DD) a `days` días de hoy. */
const day = (days) => {
  const d = new Date(Date.now() + days * 864e5)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
const at = (days, hour, min = 0) => `${day(days)}T${pad(hour)}:${pad(min)}`
/** Instante ISO con offset (para las votaciones). */
const instant = (days, hour) => `${day(days)}T${pad(hour)}:00:00+01:00`

/** Intenta entrar con la cuenta de demo; reintenta mientras el servidor aún aplica migraciones (5xx). */
async function demoLogin() {
  for (let i = 0; ; i++) {
    const res = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { origin: BASE, 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'ana@demo.dev', password: DEMO_PASSWORD }),
    })
    if (res.status < 500 || i >= 50) return res
    await new Promise((r) => setTimeout(r, 300))
  }
}

async function main() {
  const login = await demoLogin()
  if (login.ok) {
    console.log('Los datos de demo ya existen.')
    return
  }

  const ana = await account('Ana', 'ana@demo.dev')
  const luis = await account('Luis', 'luis@demo.dev')

  const cal = (
    await api('/api/calendars', {
      method: 'POST',
      cookie: ana.cookie,
      body: { name: 'Casa', description: 'Calendario compartido de Ana y Luis' },
    })
  ).json.data
  const C = `/api/calendars/${cal.id}`

  const invitation = (
    await api(`${C}/invitations`, { method: 'POST', cookie: ana.cookie, body: { role: 'editor' } })
  ).json.data
  await api(`/api/invitations/${invitation.token}/accept`, { method: 'POST', cookie: luis.cookie })

  // Turnos de Luis: patrón 2 mañanas, 2 tardes, 2 noches, 2 libres durante 6 semanas
  const templates = {}
  for (const t of [
    { name: 'Mañana', code: 'M', color: '#f59e0b', startTime: '06:00', endTime: '14:00' },
    { name: 'Tarde', code: 'T', color: '#3b82f6', startTime: '14:00', endTime: '22:00' },
    { name: 'Noche', code: 'N', color: '#8b5cf6', startTime: '22:00', endTime: '06:00' },
    { name: 'Libre', code: 'L', color: '#10b981', blocksTime: false },
  ]) {
    templates[t.code] = (
      await api(`${C}/shift-templates`, { method: 'POST', cookie: ana.cookie, body: t })
    ).json.data.id
  }
  const cycle = ['M', 'M', 'T', 'T', 'N', 'N', 'L', 'L']
  await api(`${C}/shifts`, {
    method: 'PUT',
    cookie: luis.cookie,
    body: {
      userId: luis.id,
      assignments: Array.from({ length: 42 }, (_, i) => ({
        date: day(i - 7),
        templateId: templates[cycle[i % cycle.length]],
      })),
    },
  })

  const event = (cookie, body) =>
    api(`${C}/events`, { method: 'POST', cookie, body: { timezone: TZ, ...body } })
  await event(ana.cookie, {
    title: 'Cena con amigos',
    location: 'La Lonja',
    category: 'social',
    start: at(2, 21),
    end: at(2, 23, 30),
  })
  await event(ana.cookie, {
    title: 'Yoga',
    category: 'health',
    start: at(1, 19),
    end: at(1, 20),
    recurrence: { freq: 'weekly', interval: 1, count: 10 },
  })
  await event(luis.cookie, {
    title: 'Revisión del coche',
    category: 'personal',
    start: at(4, 10),
    end: at(4, 11),
  })
  await event(ana.cookie, {
    title: 'Regalo sorpresa',
    description: 'Solo lo ve Ana: los demás ven "Ocupado/a"',
    category: 'personal',
    private: true,
    start: at(3, 17),
    end: at(3, 18),
  })
  await event(luis.cookie, {
    title: 'Escapada a la montaña',
    category: 'travel',
    allDay: true,
    start: day(12),
    end: day(14),
  })

  await api(`${C}/polls`, {
    method: 'POST',
    cookie: ana.cookie,
    body: {
      title: 'Comida familiar',
      location: 'Casa de los abuelos',
      timezone: TZ,
      options: [
        { startsAt: instant(6, 14), endsAt: instant(6, 17) },
        { startsAt: instant(7, 14), endsAt: instant(7, 17) },
        { startsAt: instant(13, 14), endsAt: instant(13, 17) },
      ],
    },
  })

  console.log(`Demo lista en ${BASE}: ana@demo.dev / luis@demo.dev, contraseña ${DEMO_PASSWORD}`)
}

main().catch((e) => {
  console.error('Error en los datos de demo:', e.message)
  process.exit(1)
})

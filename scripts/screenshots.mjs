// Capturas de todas las páginas en escritorio, tablet y móvil, en modo claro y oscuro.
// Requiere un servidor con los datos de demo (npm run seed:demo) y Chromium de Playwright.
//
// Uso: node scripts/screenshots.mjs [--base URL] [--out DIR] [--webp] [--only a,b] [--schemes light,dark]
//                                   [--viewports desktop,tablet,mobile] [--no-mutate] [--prefs JSON]
//   --base       URL del servidor (por defecto http://localhost:3000)
//   --out        carpeta de salida (por defecto docs/screenshots/current)
//   --webp       guarda en WebP (para README y portfolio); sin él, PNG
//   --only       solo las capturas con esos nombres (p. ej. calendar-month,shifts)
//   --no-mutate  no crea datos (invitación); para usarlo contra la demo pública
//   --prefs      preferencias de Ana durante las capturas, p. ej. '{"surface":"rose","accent":"pink"}';
//                se restauran al terminar
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from '@playwright/test'

const args = process.argv.slice(2)
const flag = (name) => args.includes(`--${name}`)
const option = (name, fallback) => {
  const index = args.indexOf(`--${name}`)
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback
}
const list = (name, fallback) => option(name, fallback).split(',').filter(Boolean)

const BASE = option('base', process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '')
const OUT = option('out', 'docs/screenshots/current')
const WEBP = flag('webp')
const MUTATE = !flag('no-mutate')
const ONLY = option('only', '') ? list('only', '') : null
const SCHEMES = list('schemes', 'light,dark')
const PASSWORD = 'demo-calendar'
const PREFS = option('prefs', '') ? JSON.parse(option('prefs', '')) : null

const VIEWPORTS = {
  desktop: { width: 1440, height: 900, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
  tablet: { width: 834, height: 1194, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  mobile: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
}
const SELECTED_VIEWPORTS = list('viewports', 'desktop,tablet,mobile')

mkdirSync(OUT, { recursive: true })

/** Espera a que Nuxt hidrate y a que no queden peticiones ni animaciones pendientes. */
async function settle(page) {
  await page.waitForLoadState('networkidle').catch(() => {})
  await page
    .waitForFunction(() => window.useNuxtApp?.().isHydrating === false, null, { timeout: 15_000 })
    .catch(() => {})
  await page.waitForTimeout(600)
}

async function login(context, email) {
  const res = await context.request.post(`${BASE}/api/auth/login`, {
    headers: { origin: BASE },
    data: { email, password: PASSWORD },
  })
  if (!res.ok()) throw new Error(`No se pudo entrar como ${email}: ${res.status()}`)
}

async function getJson(context, path) {
  const res = await context.request.get(`${BASE}${path}`)
  if (!res.ok()) throw new Error(`GET ${path} -> ${res.status()}`)
  return (await res.json()).data
}

/** Convierte un PNG a WebP con el propio Chromium (sin dependencias extra). */
async function toWebp(browser, png) {
  const page = await browser.newPage()
  const dataUrl = await page.evaluate(async (b64) => {
    const img = new Image()
    img.src = `data:image/png;base64,${b64}`
    await img.decode()
    const canvas = document.createElement('canvas')
    canvas.width = img.naturalWidth
    canvas.height = img.naturalHeight
    canvas.getContext('2d').drawImage(img, 0, 0)
    return canvas.toDataURL('image/webp', 0.86)
  }, png.toString('base64'))
  await page.close()
  return Buffer.from(dataUrl.split(',')[1], 'base64')
}

async function save(browser, page, name, { fullPage = true } = {}) {
  const png = await page.screenshot({ fullPage, animations: 'disabled' })
  const file = join(OUT, `${name}.${WEBP ? 'webp' : 'png'}`)
  writeFileSync(file, WEBP ? await toWebp(browser, png) : png)
  console.log('  ✓', file)
}

/** Lista de capturas: nombre, ruta y, opcionalmente, una acción previa (abrir un modal…). */
function shots({ calendarId, pollId, inviteToken }) {
  const c = `/calendars/${calendarId}`
  const firstEvent = async (page) => {
    await page.getByTestId('agenda-event').first().click()
    await page.getByRole('dialog').waitFor()
  }
  return [
    { name: 'home', path: '/', auth: false },
    { name: 'login', path: '/login', auth: false },
    { name: 'register', path: '/register', auth: false },
    ...(inviteToken ? [{ name: 'join', path: `/join/${inviteToken}`, as: 'luis' }] : []),
    { name: 'calendars', path: '/calendars' },
    { name: 'calendar-month', path: `${c}?view=month` },
    { name: 'calendar-week', path: `${c}?view=week`, fullPage: false },
    { name: 'calendar-day', path: `${c}?view=day`, fullPage: false },
    { name: 'calendar-agenda', path: `${c}?view=agenda` },
    {
      name: 'event-detail',
      path: `${c}?view=agenda`,
      before: firstEvent,
      fullPage: false,
    },
    {
      name: 'event-form',
      path: `${c}?view=month`,
      before: async (page) => {
        await page.getByTestId('new-event').first().click()
        await page.getByRole('dialog').waitFor()
      },
      fullPage: false,
    },
    { name: 'shifts', path: `${c}/shifts` },
    {
      name: 'shift-templates',
      path: `${c}/shifts`,
      before: async (page) => {
        await page.getByTestId('shift-templates-open').first().click()
        await page.getByRole('dialog').waitFor()
      },
      fullPage: false,
    },
    { name: 'overlap', path: `${c}/overlap` },
    { name: 'availability', path: `${c}/availability` },
    { name: 'polls', path: `${c}/polls` },
    ...(pollId ? [{ name: 'poll-detail', path: `${c}/polls/${pollId}` }] : []),
    {
      name: 'poll-form',
      path: `${c}/polls`,
      before: async (page) => {
        await page.getByTestId('poll-new').first().click()
        await page.getByRole('dialog').waitFor()
      },
      fullPage: false,
    },
    { name: 'activity', path: `${c}/activity` },
    { name: 'settings', path: `${c}/settings` },
    { name: 'account', path: '/account' },
  ].filter((shot) => !ONLY || ONLY.includes(shot.name))
}

async function main() {
  const browser = await chromium.launch()

  // Datos de referencia con la cuenta de Ana
  const setup = await browser.newContext()
  await login(setup, 'ana@demo.dev')
  const calendars = await getJson(setup, '/api/calendars')
  const calendar = calendars.find((item) => item.name === 'Casa') ?? calendars[0]
  if (!calendar) throw new Error('No hay calendarios: ejecuta antes npm run seed:demo')
  const polls = await getJson(setup, `/api/calendars/${calendar.id}/polls`)
  let inviteToken = null
  if (MUTATE) {
    const res = await setup.request.post(`${BASE}/api/calendars/${calendar.id}/invitations`, {
      headers: { origin: BASE },
      data: { role: 'viewer' },
    })
    if (res.ok()) inviteToken = (await res.json()).data.token
  }
  let restorePrefs = null
  if (PREFS) {
    restorePrefs = (await getJson(setup, '/api/me')).preferences
    await patchPreferences(setup, PREFS)
  }
  // Una sesión por usuario (el login tiene límite de intentos): se reutiliza en todos los contextos
  const sessions = { ana: await setup.storageState() }
  if (inviteToken) {
    const luis = await browser.newContext()
    await login(luis, 'luis@demo.dev')
    sessions.luis = await luis.storageState()
    await luis.close()
  }

  const list = shots({ calendarId: calendar.id, pollId: polls[0]?.id, inviteToken })

  for (const viewportName of SELECTED_VIEWPORTS) {
    const viewport = VIEWPORTS[viewportName]
    for (const scheme of SCHEMES) {
      console.log(`${viewportName} · ${scheme}`)
      const contexts = {}
      const contextFor = async (who) => {
        if (contexts[who]) return contexts[who]
        const context = await browser.newContext({
          viewport: { width: viewport.width, height: viewport.height },
          deviceScaleFactor: viewport.deviceScaleFactor,
          isMobile: viewport.isMobile,
          hasTouch: viewport.hasTouch,
          colorScheme: scheme,
          locale: 'es-ES',
          timezoneId: 'Europe/Madrid',
          ...(who !== 'guest' ? { storageState: sessions[who] } : {}),
        })
        contexts[who] = context
        return context
      }
      for (const shot of list) {
        const who = shot.auth === false ? 'guest' : (shot.as ?? 'ana')
        const page = await (await contextFor(who)).newPage()
        try {
          await page.goto(`${BASE}${shot.path}`)
          await settle(page)
          if (shot.before) {
            await shot.before(page)
            await page.waitForTimeout(500)
          }
          await save(browser, page, `${shot.name}-${viewportName}-${scheme}`, shot)
        } catch (error) {
          console.error(`  ✗ ${shot.name}: ${error.message.split('\n')[0]}`)
        } finally {
          await page.close()
        }
      }
      await Promise.all(Object.values(contexts).map((context) => context.close()))
    }
  }
  if (restorePrefs) await patchPreferences(setup, restorePrefs)
  await setup.close()
  await browser.close()
}

async function patchPreferences(context, preferences) {
  const res = await context.request.patch(`${BASE}/api/me`, {
    headers: { origin: BASE },
    data: { preferences },
  })
  if (!res.ok()) throw new Error(`PATCH /api/me -> ${res.status()}`)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})

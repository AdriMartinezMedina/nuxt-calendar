import AxeBuilder from '@axe-core/playwright'
import {
  expect,
  test,
  type APIRequestContext,
  type Browser,
  type Page,
  type TestInfo,
} from '@playwright/test'
import { PASSWORD, open, registerAndLand, uniqueEmail } from './helpers'

// Un administrador por proyecto (NUXT_ADMIN_EMAILS en playwright.config.ts): los tests del
// archivo van en serie para que no se registre dos veces a la vez.
test.describe.configure({ mode: 'serial' })

const adminEmail = (testInfo: TestInfo) => `admin-${testInfo.project.name}@example.com`

/** Inicia sesión como administrador, registrándolo la primera vez. */
async function loginAsAdmin(page: Page, testInfo: TestInfo) {
  const email = adminEmail(testInfo)
  await open(page, '/login')
  const registered = await page.request.post('/api/auth/register', {
    data: { name: 'Admin', email, password: PASSWORD },
  })
  if (registered.status() === 409) {
    const login = await page.request.post('/api/auth/login', {
      data: { email, password: PASSWORD },
    })
    expect(login.status()).toBe(200)
  } else {
    expect(registered.status()).toBe(201)
  }
}

/** Abre el panel desde la navegación (escritorio) o desde el menú de usuario (móvil y tablet). */
async function openAdminFromNav(page: Page) {
  const nav = page.getByTestId('nav-admin')
  if (await nav.isVisible()) {
    await nav.click()
  } else {
    await page.getByTestId('user-menu').click()
    await page.getByRole('menuitem', { name: 'Administración' }).click()
  }
  await expect(page).toHaveURL(/\/admin/)
  await expect(page.getByRole('heading', { name: 'Administración', level: 1 })).toBeVisible()
}

async function postJson(request: APIRequestContext, url: string, data: unknown) {
  const res = await request.post(url, { data })
  expect(res.status(), await res.text()).toBe(201)
  return ((await res.json()) as { data: { id: string } }).data
}

/** Una usuaria normal (en su propio navegador) con un calendario, un evento y uno privado. */
async function seedRegularUser(browser: Browser, suffix: string) {
  const context = await browser.newContext({
    locale: 'es-ES',
    baseURL: test.info().project.use.baseURL,
  })
  const page = await context.newPage()
  const email = uniqueEmail('ana')
  await registerAndLand(page, `Ana ${suffix}`, email)
  const calendar = await postJson(page.request, '/api/calendars', {
    name: `Casa ${suffix}`,
    description: 'Calendario de prueba',
  })
  for (const event of [
    { title: `Cena ${suffix}`, start: '2030-06-15T21:00', end: '2030-06-15T23:00' },
    {
      title: `Secreto ${suffix}`,
      start: '2030-06-16T10:00',
      end: '2030-06-16T11:00',
      private: true,
    },
  ]) {
    await postJson(page.request, `/api/calendars/${calendar.id}/events`, {
      allDay: false,
      timezone: 'Europe/Madrid',
      ...event,
    })
  }
  return { context, page, email, calendarId: calendar.id, name: `Ana ${suffix}` }
}

const suffixOf = () => Math.random().toString(36).slice(2, 8)

test.describe('panel de administración', () => {
  test('un usuario normal no ve el panel: 404 en la página y en la API', async ({ page }) => {
    await registerAndLand(page, 'Luis')
    await expect(page.getByTestId('nav-admin')).toHaveCount(0)
    await page.getByTestId('user-menu').click()
    await expect(page.getByRole('menuitem', { name: 'Administración' })).toHaveCount(0)
    await page.keyboard.press('Escape')

    const response = await page.goto('/admin')
    expect(response?.status()).toBe(404)
    await expect(page.getByRole('heading', { name: 'Administración' })).toHaveCount(0)

    for (const url of [
      '/api/admin/stats',
      '/api/admin/users',
      '/api/admin/calendars',
      '/api/admin/events',
    ]) {
      expect((await page.request.get(url)).status(), url).toBe(404)
    }
    const me = (await (await page.request.get('/api/me')).json()) as { data: { id: string } }
    const patch = await page.request.patch(`/api/admin/users/${me.data.id}`, {
      data: { role: 'admin' },
    })
    expect(patch.status()).toBe(404)
  })

  test('sin sesión, /admin lleva al inicio de sesión', async ({ page }) => {
    await open(page, '/admin')
    await expect(page).toHaveURL(/\/login\?redirect=(%2F|\/)admin$/)
    expect((await page.request.get('/api/admin/stats')).status()).toBe(401)
  })

  test('el admin ve usuarios, calendarios con sus miembros y eventos, sin revelar los privados', async ({
    page,
    browser,
  }, testInfo) => {
    const suffix = suffixOf()
    const ana = await seedRegularUser(browser, suffix)
    await loginAsAdmin(page, testInfo)
    await open(page, '/calendars')
    await openAdminFromNav(page)

    // Resumen
    for (const id of ['users', 'calendars', 'events', 'polls']) {
      await expect(page.getByTestId(`admin-stat-${id}`)).toBeVisible()
    }

    // Usuarios: aparece Ana con su email; el propio admin, marcado como tal y por configuración.
    await page.getByTestId('admin-search').fill(ana.email)
    const anaRow = page.getByTestId('admin-user-row')
    await expect(anaRow).toHaveCount(1)
    await expect(anaRow).toContainText(ana.name)
    await expect(anaRow).toContainText('Usuario')
    await page.getByTestId('admin-search').fill(adminEmail(testInfo))
    await expect(page.getByTestId('admin-user-row')).toContainText('Por configuración')
    await expect(page.getByTestId('admin-user-row').getByTestId('admin-role-badge')).toBeVisible()
    // A sí mismo no puede quitarse el rol.
    await expect(page.getByTestId('admin-remove-admin')).toHaveCount(0)

    // Calendarios: detalle con miembros y eventos; el privado sale como «Ocupado/a».
    await page.getByTestId('admin-tab-calendars').click()
    await expect(page).toHaveURL(/tab=calendars/)
    await page.getByTestId('admin-search').fill(`Casa ${suffix}`)
    await expect(page.getByTestId('admin-calendar-row')).toHaveCount(1)
    await page.getByTestId('admin-calendar-open').click()
    await expect(page).toHaveURL(new RegExp(`calendar=${ana.calendarId}`))
    const detail = page.getByTestId('admin-calendar-detail')
    await expect(detail.getByRole('heading', { name: `Casa ${suffix}` })).toBeVisible()
    await expect(detail.getByTestId('admin-member')).toHaveCount(1)
    await expect(detail.getByTestId('admin-member')).toContainText(ana.name)
    await expect(detail.getByTestId('admin-member')).toContainText('Propietario')
    await expect(detail.getByTestId('admin-calendar-event')).toHaveCount(2)
    await expect(detail).toContainText(`Cena ${suffix}`)
    await expect(detail).toContainText('Ocupado/a')
    await expect(page.getByText(`Secreto ${suffix}`)).toHaveCount(0)

    // Recargar conserva la pestaña y el calendario elegido.
    await open(page, page.url())
    await expect(detail.getByRole('heading', { name: `Casa ${suffix}` })).toBeVisible()

    // Eventos de ese calendario.
    await detail.getByRole('button', { name: 'Ver todos sus eventos' }).click()
    await expect(page).toHaveURL(/tab=events/)
    const rows = page.getByTestId('admin-event-row')
    await expect(rows).toHaveCount(2)
    await expect(rows.first()).toContainText(`Casa ${suffix}`)
    await expect(
      page.getByTestId('admin-event-title').filter({ hasText: 'Ocupado/a' }),
    ).toHaveCount(1)

    // La búsqueda tampoco encuentra el privado por su título.
    await page.getByTestId('admin-events-clear-calendar').click()
    await page.getByTestId('admin-search').fill(`Secreto ${suffix}`)
    await expect(page.getByText('No hay eventos que coincidan.')).toBeVisible()
    await page.getByTestId('admin-search').fill(`Cena ${suffix}`)
    await expect(rows).toHaveCount(1)
    await expect(rows).toContainText(ana.name)

    // Pasados: no hay ninguno de 2030.
    await page.getByTestId('admin-events-when').click()
    await page.getByRole('option', { name: 'Pasados' }).click()
    await expect(page.getByText('No hay eventos que coincidan.')).toBeVisible()

    await ana.context.close()
  })

  test('el admin da y quita el rol a otro usuario; el cambio llega a su sesión sin reiniciarla', async ({
    page,
    browser,
  }, testInfo) => {
    const suffix = suffixOf()
    const ana = await seedRegularUser(browser, suffix)
    await loginAsAdmin(page, testInfo)
    await open(page, '/admin')

    await page.getByTestId('admin-search').fill(ana.email)
    await page.getByTestId('admin-make-admin').click()
    await page.getByRole('dialog').getByRole('button', { name: 'Hacer admin' }).click()
    await expect(page.getByText(`${ana.name} ya es administrador/a`, { exact: true })).toBeVisible()
    await expect(page.getByTestId('admin-user-row').getByTestId('admin-role-badge')).toBeVisible()

    // Ana, con la misma sesión, ya puede entrar.
    await open(ana.page, '/admin')
    await expect(ana.page.getByRole('heading', { name: 'Administración', level: 1 })).toBeVisible()
    expect((await ana.page.request.get('/api/admin/stats')).status()).toBe(200)

    await page.getByTestId('admin-remove-admin').click()
    await page.getByRole('dialog').getByRole('button', { name: 'Quitar admin' }).click()
    await expect(
      page.getByText(`${ana.name} ya no es administrador/a`, { exact: true }),
    ).toBeVisible()
    await expect(page.getByTestId('admin-make-admin')).toBeVisible()

    expect((await ana.page.request.get('/api/admin/stats')).status()).toBe(404)
    const response = await ana.page.goto('/admin')
    expect(response?.status()).toBe(404)

    // Los administradores por configuración no pierden el rol por la API.
    const users = (await (await page.request.get('/api/admin/users')).json()) as {
      data: { id: string; email: string }[]
    }
    const me = users.data.find((u) => u.email === adminEmail(testInfo))!
    const selfDemotion = await page.request.patch(`/api/admin/users/${me.id}`, {
      data: { role: 'user' },
    })
    expect(selfDemotion.status()).toBe(409)

    await ana.context.close()
  })

  for (const scheme of ['light', 'dark'] as const) {
    test(`accesibilidad del panel (${scheme})`, async ({ page, browser }, testInfo) => {
      const ana = await seedRegularUser(browser, suffixOf())
      await page.emulateMedia({ colorScheme: scheme })
      await loginAsAdmin(page, testInfo)
      for (const tab of ['users', 'calendars', 'events']) {
        const url =
          tab === 'calendars'
            ? `/admin?tab=calendars&calendar=${ana.calendarId}`
            : `/admin?tab=${tab}`
        await open(page, url)
        await expect(page.getByRole('tabpanel')).toBeVisible()
        if (tab === 'calendars')
          await expect(page.getByTestId('admin-member').first()).toBeVisible()
        if (tab === 'events')
          await expect(page.getByTestId('admin-event-row').first()).toBeVisible()
        const { violations } = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
          .exclude('#nuxt-devtools-container')
          .analyze()
        const serious = violations
          .filter((v) => v.impact === 'serious' || v.impact === 'critical')
          .map((v) => ({
            tab,
            id: v.id,
            targets: v.nodes.slice(0, 5).map((n) => n.target.join(' ')),
          }))
        expect.soft(serious, JSON.stringify(serious, null, 2)).toEqual([])
        // Sin scroll horizontal de la página (las tablas se desplazan dentro de su caja).
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        )
        expect(overflow).toBeLessThanOrEqual(0)
      }
      await ana.context.close()
    })
  }
})

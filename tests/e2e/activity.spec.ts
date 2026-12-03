import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import {
  createCalendar,
  createInvitation,
  open,
  openCalendarSection,
  registerAndLand,
} from './helpers'

const body = (title: string, start = '2030-06-15T20:00', end = '2030-06-15T22:00', extra = {}) => ({
  title,
  allDay: false,
  start,
  end,
  timezone: 'Europe/Madrid',
  ...extra,
})

async function setup(page: Page, name = 'Ana') {
  await registerAndLand(page, name)
  await createCalendar(page, 'Actividad', undefined, { settings: false })
  return /\/calendars\/([0-9a-f-]{36})/.exec(page.url())![1]!
}

async function createEvent(request: APIRequestContext, id: string, title: string, extra = {}) {
  const response = await request.post(`/api/calendars/${id}/events`, {
    data: body(title, undefined, undefined, extra),
  })
  expect(response.status()).toBe(201)
  return (await response.json()).data.id as string
}

test.describe('actividad del calendario', () => {
  test('crear, mover y borrar un evento aparece con la frase correcta', async ({ page }) => {
    const id = await setup(page)
    await openCalendarSection(page, 'calendar-activity')
    await expect(page).toHaveURL(/\/calendars\/[0-9a-f-]{36}\/activity$/)
    await expect(page.getByTestId('activity-empty')).toBeVisible()

    const eventId = await createEvent(page.request, id, 'Cena')
    const moved = await page.request.patch(`/api/calendars/${id}/events/${eventId}`, {
      data: body('Cena', '2030-06-16T20:00', '2030-06-16T22:00'),
    })
    expect(moved.status()).toBe(200)
    expect((await page.request.delete(`/api/calendars/${id}/events/${eventId}`)).status()).toBe(200)

    await open(page, `/calendars/${id}/activity`)
    const items = page.getByTestId('activity-item')
    await expect(items).toHaveCount(3)
    await expect(items.nth(0)).toHaveText(/Ana eliminó el evento «Cena»/)
    await expect(items.nth(1)).toHaveText(/Ana movió «Cena» del .+ al .+/)
    await expect(items.nth(2)).toHaveText(/Ana creó el evento «Cena»/)
    await expect(page.getByTestId('activity-day')).toHaveCount(1)
  })

  test('pagina con "Cargar más"', async ({ page }) => {
    const id = await setup(page)
    for (let i = 1; i <= 22; i++) await createEvent(page.request, id, `Plan ${i}`)
    await open(page, `/calendars/${id}/activity`)
    await expect(page.getByTestId('activity-item')).toHaveCount(20)
    await page.getByTestId('activity-more').click()
    await expect(page.getByTestId('activity-item')).toHaveCount(22)
    await expect(page.getByTestId('activity-more')).toHaveCount(0)
    await expect(page.getByTestId('activity-item').first()).toHaveText(
      /Ana creó el evento «Plan 22»/,
    )
  })

  test.describe('con la API caída', () => {
    // El service worker de la PWA atiende las peticiones antes que page.route.
    test.use({ serviceWorkers: 'block' })

    test('muestra un error con reintento si falla la carga', async ({ page }) => {
      const id = await setup(page)
      await page.route(`**/api/calendars/${id}/activity*`, (route) =>
        route.fulfill({ status: 500, body: '{}' }),
      )
      await open(page, `/calendars/${id}/activity`)
      await expect(page.getByText('No se ha podido cargar la actividad.')).toBeVisible()
      await page.unroute(`**/api/calendars/${id}/activity*`)
      await page.getByRole('button', { name: 'Reintentar' }).click()
      await expect(page.getByTestId('activity-empty')).toBeVisible()
    })
  })

  test('los eventos privados ajenos se muestran redactados y la API no filtra datos', async ({
    page,
    browser,
    playwright,
    baseURL,
  }) => {
    await registerAndLand(page, 'Ana')
    await createCalendar(page, 'Privacidad')
    const link = await createInvitation(page, 'Solo lectura')
    const id = /\/calendars\/([0-9a-f-]{36})/.exec(page.url())![1]!
    await createEvent(page.request, id, 'Sorpresa Zeta', { private: true })
    await createEvent(page.request, id, 'Comida')

    const guestContext = await browser.newContext({ locale: 'es-ES' })
    const guest = await guestContext.newPage()
    await registerAndLand(guest, 'Pau')
    await open(guest, link)
    await guest.getByRole('button', { name: 'Unirme al calendario' }).click()
    await expect(guest).toHaveURL(/\/calendars\/[0-9a-f-]{36}$/)

    await open(guest, `/calendars/${id}/activity`)
    await expect(
      guest.getByTestId('activity-item').filter({ hasText: 'Se creó un evento privado' }),
    ).toBeVisible()
    await expect(
      guest.getByTestId('activity-item').filter({ hasText: 'Ana creó el evento «Comida»' }),
    ).toBeVisible()
    await expect(guest.getByText('Sorpresa Zeta')).toHaveCount(0)

    // Un lector puede leer; el JSON no contiene el título ni emails.
    const raw = await guest.request.get(`/api/calendars/${id}/activity`)
    expect(raw.status()).toBe(200)
    const text = await raw.text()
    expect(text).not.toContain('Sorpresa Zeta')
    expect(text).not.toMatch(/@example\.com/)

    // La creadora sí ve el título.
    await open(page, `/calendars/${id}/activity`)
    await expect(page.getByText('Ana creó el evento «Sorpresa Zeta»')).toBeVisible()

    const anonymous = await playwright.request.newContext({ baseURL })
    expect((await anonymous.get(`/api/calendars/${id}/activity`)).status()).toBe(401)
    const strangerContext = await browser.newContext({ locale: 'es-ES' })
    const stranger = await strangerContext.newPage()
    await registerAndLand(stranger, 'Eva')
    expect((await stranger.request.get(`/api/calendars/${id}/activity`)).status()).toBe(404)
    expect((await page.request.get(`/api/calendars/${id}/activity?before=basura`)).status()).toBe(
      422,
    )
    expect((await page.request.get(`/api/calendars/${id}/activity?limit=abc`)).status()).toBe(422)
    const capped = await (await page.request.get(`/api/calendars/${id}/activity?limit=500`)).json()
    expect(capped.data.length).toBeLessThanOrEqual(50)
    await anonymous.dispose()
    await guestContext.close()
    await strangerContext.close()
  })
})

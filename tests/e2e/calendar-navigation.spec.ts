import { expect, test, type Page } from '@playwright/test'
import { createCalendar, open, registerAndLand } from './helpers'

async function setup(page: Page) {
  await registerAndLand(page, 'Ana')
  await createCalendar(page, 'Casa', undefined, { settings: false })
  return /\/calendars\/([0-9a-f-]{36})/.exec(page.url())![1]!
}

test.describe('navegación del calendario', () => {
  test('pulsar en cualquier parte de un día del mes abre su vista de día', async ({ page }) => {
    const id = await setup(page)
    await open(page, `/calendars/${id}?view=month&date=2030-06-15`)
    const cell = page.locator('[data-testid="day-cell"][data-date="2030-06-19"]')
    // Zona vacía de la celda, lejos del número (en escritorio la celda es mucho mayor que él).
    const box = (await cell.boundingBox())!
    await cell.click({ position: { x: box.width * 0.75, y: box.height * 0.6 } })
    await expect(page).toHaveURL(/view=day/)
    await expect(page).toHaveURL(/date=2030-06-19/)
  })

  test('«Nuevo evento» propone el día que se está viendo', async ({ page }) => {
    const id = await setup(page)
    const form = page.getByRole('dialog')

    await open(page, `/calendars/${id}?view=day&date=2030-06-19`)
    await page.getByTestId('new-event').click()
    await expect(form.getByLabel('Inicio')).toHaveValue(/^2030-06-19T\d{2}:00$/)
    await page.keyboard.press('Escape')

    // En una semana que no contiene hoy, el día elegido (el de la URL).
    await open(page, `/calendars/${id}?view=week&date=2030-06-20`)
    await page.getByTestId('new-event').click()
    await expect(form.getByLabel('Inicio')).toHaveValue(/^2030-06-20T\d{2}:00$/)
    await page.keyboard.press('Escape')

    // Si el periodo visible contiene hoy, se propone hoy.
    await open(page, `/calendars/${id}?view=month`)
    await page.getByTestId('new-event').click()
    const today = new Date()
    const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
    await expect(form.getByLabel('Inicio')).toHaveValue(new RegExp(`^${iso}T`))
  })

  test('un evento creado en una vista aparece en las demás sin recargar', async ({ page }) => {
    const id = await setup(page)
    await open(page, `/calendars/${id}?view=month&date=2030-06-15`)
    // Como en la app instalada: la página la controla el service worker (caché de la API).
    await page.evaluate(() => navigator.serviceWorker?.ready)
    await open(page, `/calendars/${id}?view=month&date=2030-06-15`)
    // Se visitan antes la semana y el día, esperando a que carguen, para que sus datos queden en caché.
    for (const view of ['week', 'day', 'month']) {
      const loaded = page.waitForResponse(
        (r) => r.url().includes('/events?') && r.request().method() === 'GET',
      )
      await page.getByTestId(`view-${view}`).click()
      await expect(page).toHaveURL(new RegExp(`view=${view}`))
      await loaded
    }

    await page.getByTestId('new-event').click()
    const form = page.getByRole('dialog')
    await form.getByLabel('Título').fill('Cena en casa')
    await form.getByLabel('Inicio').fill('2030-06-15T21:00')
    await form.getByLabel('Fin').fill('2030-06-15T22:00')
    await form.getByRole('button', { name: 'Crear', exact: true }).click()
    await expect(page.getByText('Evento creado', { exact: true })).toBeVisible()

    const chip = page.getByTestId('event-chip').filter({ hasText: 'Cena en casa' })
    await page.getByTestId('view-week').click()
    await expect(chip).toBeVisible()
    await page.getByTestId('view-day').click()
    await expect(chip).toBeVisible()
  })
})

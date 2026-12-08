import { expect, test } from '@playwright/test'
import { PASSWORD, createCalendar, open, registerAndLand } from './helpers'

test.describe('mi cuenta', () => {
  test('el tema elegido se aplica al momento y se conserva al recargar', async ({ page }) => {
    await registerAndLand(page, 'Ana')
    await page.getByTestId('user-menu').click()
    await page.getByRole('menuitem', { name: 'Mi cuenta' }).click()
    await expect(page).toHaveURL(/\/account$/)

    const html = page.locator('html')
    await expect(html).toHaveAttribute('data-accent', 'ink')
    await page.getByTestId('accent-indigo').click()
    await expect(html).toHaveAttribute('data-accent', 'indigo')
    await page.getByTestId('surface-cool').click()
    await expect(html).toHaveAttribute('data-surface', 'cool')
    await expect(page.getByTestId('accent-indigo')).toHaveAttribute('aria-pressed', 'true')

    // Se pinta ya desde el servidor: el HTML inicial lleva el tema.
    // (Se reintenta: el guardado termina en segundo plano tras el cambio optimista.)
    await expect
      .poll(async () => (await page.request.get('/account')).text())
      .toMatch(/<html[^>]*data-accent="indigo"[^>]*data-surface="cool"|<html[^>]*data-surface="cool"[^>]*data-accent="indigo"/)
    await open(page, '/account')
    await expect(html).toHaveAttribute('data-accent', 'indigo')
    await expect(html).toHaveAttribute('data-surface', 'cool')

    await page.getByTestId('mode-dark').click()
    await expect(html).toHaveClass(/dark/)
  })

  test('fondos tintados y fondo personalizado', async ({ page }) => {
    await registerAndLand(page, 'Lucía')
    await open(page, '/account')
    const html = page.locator('html')

    await page.getByTestId('surface-rose').click()
    await page.getByTestId('accent-pink').click()
    await expect(html).toHaveAttribute('data-surface', 'rose')
    await expect(html).toHaveAttribute('data-accent', 'pink')
    // El fondo de la página ya no es gris: lleva el matiz rosa.
    await expect(page.locator('body')).not.toHaveCSS('background-color', 'rgb(245, 245, 244)')

    await page.getByTestId('surface-custom-input').fill('#7c3aed')
    await expect(html).toHaveAttribute('data-surface', 'custom')
    await expect(html).toHaveAttribute('style', /--tint-h: \d+; --tint-k: [\d.]+/)
    await expect(page.getByTestId('surface-custom')).toHaveClass(/border-inverted/)

    // Se pinta desde el servidor tras recargar.
    await expect
      .poll(async () => (await page.request.get('/account')).text())
      .toMatch(/data-surface="custom"/)
    await open(page, '/calendars')
    await expect(html).toHaveAttribute('data-surface', 'custom')
    await expect(html).toHaveAttribute('style', /--tint-h/)
  })

  test('inicio de semana, vista por defecto y colores por categoría', async ({ page }) => {
    await registerAndLand(page, 'Ana')
    const update = await page.request.patch('/api/me', {
      data: { preferences: { weekStart: 0, defaultView: 'agenda' } },
    })
    expect(update.status()).toBe(200)

    await open(page, '/calendars')
    await createCalendar(page, 'Casa', undefined, { settings: false })
    // Sin `view` en la URL se abre la vista preferida.
    await expect(page.getByTestId('view-agenda')).toHaveAttribute('aria-pressed', 'true')

    const id = /\/calendars\/([0-9a-f-]{36})/.exec(page.url())![1]!
    const created = await page.request.post(`/api/calendars/${id}/events`, {
      data: {
        title: 'Revisión médica',
        allDay: false,
        start: '2030-06-12T10:00',
        end: '2030-06-12T11:00',
        timezone: 'Europe/Madrid',
        category: 'health',
        color: '#ec4899',
      },
    })
    expect(created.status()).toBe(201)

    // El 12 de junio de 2030 es miércoles: con semanas de domingo, la semana empieza el 9.
    await open(page, `/calendars/${id}?view=week&date=2030-06-12`)
    await expect(page.getByTestId('period-title')).toContainText('9 jun')

    const chip = page.getByTestId('event-chip').first()
    await expect(chip).toHaveCSS('box-shadow', /236, 72, 153/)

    await page.getByTestId('color-mode').click()
    await page.getByRole('menuitem', { name: 'Categoría' }).click()
    await expect(page.getByTestId('color-legend')).toContainText('Salud')
    // Verde esmeralda de «Salud» (#10b981).
    await expect(chip).toHaveCSS('box-shadow', /16, 185, 129/)
    await expect(page.getByTestId('color-mode')).toContainText('Categoría')
  })

  test('cambia la contraseña y entra con la nueva', async ({ page }) => {
    const email = await registerAndLand(page, 'Ana')
    await open(page, '/account')
    const form = page.getByTestId('password-form')
    await form.getByLabel('Contraseña actual').fill('incorrecta-1')
    await form.getByLabel('Contraseña nueva').fill('otra-clave-123')
    await form.getByRole('button', { name: 'Guardar contraseña' }).click()
    await expect(form.getByText('La contraseña actual no es correcta.')).toBeVisible()

    await form.getByLabel('Contraseña actual').fill(PASSWORD)
    await form.getByRole('button', { name: 'Guardar contraseña' }).click()
    await expect(page.getByText('Contraseña guardada', { exact: true })).toBeVisible()

    await page.getByTestId('user-menu').click()
    await page.getByRole('menuitem', { name: 'Cerrar sesión' }).click()
    await expect(page).toHaveURL(/\/login$/)
    await page.getByLabel('Email').fill(email)
    await page.getByLabel('Contraseña').fill('otra-clave-123')
    await page.getByRole('button', { name: 'Entrar' }).click()
    await expect(page).toHaveURL(/\/calendars$/)
  })

  test('borra la cuenta tras confirmar con el email', async ({ page }) => {
    const email = await registerAndLand(page, 'Ana')
    await createCalendar(page, 'Solo mío', undefined, { settings: false })
    await open(page, '/account')

    await page.getByTestId('delete-account').click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByTestId('plan-deleted')).toContainText('Solo mío')
    const confirm = dialog.getByTestId('delete-account-confirm')
    await expect(confirm).toBeDisabled()
    await dialog.getByTestId('delete-confirm').fill(email)
    await confirm.click()
    await expect(page).toHaveURL(/\/$/)

    const login = await page.request.post('/api/auth/login', {
      data: { email, password: PASSWORD },
    })
    expect(login.status()).toBe(401)
  })

  test('exporta los datos en JSON', async ({ page }) => {
    const email = await registerAndLand(page, 'Ana')
    const res = await page.request.get('/api/me/export')
    expect(res.status()).toBe(200)
    expect(res.headers()['content-disposition']).toContain('attachment')
    const data = await res.json()
    expect(data.account.email).toBe(email)
  })
})

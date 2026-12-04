import { expect, test } from '@playwright/test'
import {
  PASSWORD,
  createCalendar,
  createInvitation,
  open,
  openSettings,
  registerAndLand,
  uniqueEmail,
} from './helpers'

test.describe('compartir calendarios', () => {
  test('el propietario invita por enlace y el invitado se une como solo lectura', async ({
    page,
    browser,
  }) => {
    await registerAndLand(page, 'Ana')
    await createCalendar(page, 'Pareja')
    const link = await createInvitation(page, 'Solo lectura')
    expect(link).toMatch(/\/join\/[\w-]+$/)

    const guestContext = await browser.newContext({ locale: 'es-ES' })
    const guest = await guestContext.newPage()

    // Sin sesión: se pasa por el registro y se vuelve a la invitación.
    await guest.goto(link)
    await expect(guest).toHaveURL(/\/login\?redirect=/)
    await guest.getByRole('link', { name: 'Crear cuenta' }).click()
    await expect(guest).toHaveURL(/\/register/)
    await guest.waitForFunction(
      () =>
        (window as unknown as { useNuxtApp?: () => { isHydrating: boolean } }).useNuxtApp?.()
          .isHydrating === false,
    )
    await guest.getByLabel('Nombre').fill('Luis')
    await guest.getByLabel('Email').fill(uniqueEmail('luis'))
    await guest.getByLabel('Contraseña').fill(PASSWORD)
    await guest.getByRole('button', { name: 'Crear cuenta' }).click()
    await expect(guest).toHaveURL(/\/join\//)
    await expect(guest.getByText(/«Pareja» como solo lectura/)).toBeVisible()

    await guest.getByRole('button', { name: 'Unirme al calendario' }).click()
    await expect(guest).toHaveURL(/\/calendars\/[0-9a-f-]{36}$/)
    await expect(guest.getByRole('heading', { name: 'Pareja', level: 1 })).toBeVisible()
    await openSettings(guest)
    await expect(guest.getByTestId('member-row')).toHaveCount(2)
    // Un lector no gestiona invitaciones ni ajustes.
    await expect(guest.getByRole('heading', { name: 'Invitaciones' })).toHaveCount(0)
    await expect(guest.getByRole('heading', { name: 'Datos del calendario' })).toHaveCount(0)
    await expect(guest.getByRole('heading', { name: 'Zona de peligro' })).toHaveCount(0)

    await page.reload()
    await expect(page.getByTestId('member-row')).toHaveCount(2)

    // El invitado sale del calendario.
    await guest.getByRole('button', { name: 'Salir' }).click()
    await guest.getByRole('dialog').getByRole('button', { name: 'Salir' }).click()
    await expect(guest).toHaveURL(/\/calendars$/)
    await expect(guest.getByText('Aún no tienes calendarios')).toBeVisible()

    await guestContext.close()
  })

  test('el propietario cambia el rol de un miembro y lo expulsa', async ({ page, browser }) => {
    await registerAndLand(page, 'Ana')
    await createCalendar(page, 'Amigos')
    const link = await createInvitation(page, 'Editor')

    const guestContext = await browser.newContext({ locale: 'es-ES' })
    const guest = await guestContext.newPage()
    await registerAndLand(guest, 'Pau')
    await open(guest, new URL(link).pathname)
    await guest.getByRole('button', { name: 'Unirme al calendario' }).click()
    await expect(guest).toHaveURL(/\/calendars\/[0-9a-f-]{36}$/)

    await page.reload()
    await page.getByRole('combobox', { name: 'Rol: Pau' }).click()
    await page.getByRole('option', { name: 'Solo lectura' }).click()
    await expect(page.getByText('Miembro actualizado', { exact: true })).toBeVisible()

    await page
      .getByTestId('member-row')
      .filter({ hasText: 'Pau' })
      .getByRole('button', { name: 'Quitar' })
      .click()
    await page.getByRole('dialog').getByRole('button', { name: 'Quitar' }).click()
    await expect(page.getByTestId('member-row')).toHaveCount(1)

    await guest.goto('/calendars')
    await expect(guest.getByText('Aún no tienes calendarios')).toBeVisible()
    await guestContext.close()
  })

  test('una invitación revocada deja de funcionar', async ({ page }) => {
    await registerAndLand(page, 'Ana')
    await createCalendar(page, 'Familia')
    const link = await createInvitation(page, 'Editor')

    await page.getByRole('button', { name: 'Revocar' }).click()
    await expect(page.getByTestId('invitation-row')).toHaveCount(0)

    await open(page, new URL(link).pathname)
    await expect(page.getByText('Esta invitación no es válida o ha caducado')).toBeVisible()
  })

  test('una invitación por email solo la acepta ese email', async ({ page, browser }) => {
    await registerAndLand(page, 'Ana')
    await createCalendar(page, 'Privado')
    const link = await createInvitation(page, 'Editor', 'otra.persona@example.com')

    const intruderContext = await browser.newContext({ locale: 'es-ES' })
    const intruder = await intruderContext.newPage()
    await registerAndLand(intruder, 'Intruso')
    await open(intruder, new URL(link).pathname)
    await intruder.getByRole('button', { name: 'Unirme al calendario' }).click()
    await expect(intruder.getByRole('alert')).toContainText('para otra dirección de email')
    await expect(intruder).toHaveURL(/\/join\//)
    await intruderContext.close()
  })

  test('el miembro cambia su propio color', async ({ page }) => {
    await registerAndLand(page, 'Ana')
    await createCalendar(page, 'Colores')
    await page.getByRole('button', { name: 'Cambiar color' }).click()
    await page.getByRole('button', { name: '#3b82f6' }).click()
    await expect(page.getByText('Miembro actualizado', { exact: true })).toBeVisible()
    // La muestra del botón de color refleja el color guardado.
    await expect(
      page
        .getByTestId('member-row')
        .getByRole('button', { name: 'Cambiar color' })
        .locator('span[aria-hidden]')
        .first(),
    ).toHaveCSS('background-color', 'rgb(59, 130, 246)')
  })
})

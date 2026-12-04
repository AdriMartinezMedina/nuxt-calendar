import { expect, test } from '@playwright/test'
import { createCalendar, open, openSettings, registerAndLand } from './helpers'

test.describe('calendarios', () => {
  test('crear, listar, editar y eliminar un calendario', async ({ page }) => {
    await registerAndLand(page, 'Ana')
    await createCalendar(page, 'Pareja', 'Turnos y planes')
    await expect(page.getByText('Turnos y planes', { exact: true })).toBeVisible()
    await expect(page.getByTestId('member-row')).toHaveCount(1)

    await page.getByRole('link', { name: 'Volver al calendario' }).click()
    await page.getByRole('link', { name: 'Mis calendarios' }).click()
    const card = page.getByTestId('calendar-card')
    await expect(card).toHaveCount(1)
    await expect(card).toContainText('Pareja')
    await expect(card).toContainText('Propietario')
    await expect(card).toContainText('1 miembro')

    await card.click()
    await openSettings(page)
    const settings = page.locator('form').filter({ has: page.getByLabel('Descripción') })
    await settings.getByLabel('Nombre').fill('Familia')
    await settings.getByRole('button', { name: 'Guardar' }).click()
    // En Ajustes el h1 es la sección; el nombre del calendario va en las migas.
    await expect(page.getByRole('link', { name: 'Volver al calendario: Familia' })).toBeVisible()

    await page.getByRole('button', { name: 'Eliminar calendario' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Eliminar', exact: true }).click()
    await expect(page).toHaveURL(/\/calendars$/)
    await expect(page.getByText('Aún no tienes calendarios')).toBeVisible()
  })

  test('el nombre es obligatorio al crear', async ({ page }) => {
    await registerAndLand(page)
    await page.getByRole('button', { name: 'Nuevo calendario' }).first().click()
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('button', { name: 'Crear', exact: true }).click()
    await expect(dialog.getByText('Este campo es obligatorio')).toBeVisible()
  })

  test('un calendario inexistente o ajeno muestra un error', async ({ page }) => {
    await registerAndLand(page)
    await open(page, '/calendars/00000000-0000-4000-8000-000000000000')
    await expect(page.getByText('El calendario no existe o no tienes acceso')).toBeVisible()
  })
})

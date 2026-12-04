import { expect, type Page } from '@playwright/test'

export const PASSWORD = 'password123'

export function uniqueEmail(prefix = 'user') {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`
}

/** Navega y espera a que Nuxt hidrate, para que los formularios no se envíen de forma nativa. */
export async function open(page: Page, url: string) {
  await page.goto(url)
  await page.waitForFunction(
    () =>
      (window as unknown as { useNuxtApp?: () => { isHydrating: boolean } }).useNuxtApp?.()
        .isHydrating === false,
  )
}

export async function register(page: Page, name = 'Ana', email = uniqueEmail()) {
  await open(page, '/register')
  await page.getByLabel('Nombre').fill(name)
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Contraseña').fill(PASSWORD)
  await page.getByRole('button', { name: 'Crear cuenta' }).click()
  return email
}

export async function registerAndLand(page: Page, name = 'Ana', email = uniqueEmail()) {
  await register(page, name, email)
  await expect(page).toHaveURL(/\/calendars$/)
  return email
}

/** Crea un calendario. Por defecto termina en sus ajustes; con `settings: false` se queda en la vista. */
export async function createCalendar(
  page: Page,
  name: string,
  description?: string,
  { settings = true } = {},
) {
  await page.getByRole('button', { name: 'Nuevo calendario' }).first().click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Nombre').fill(name)
  if (description) await dialog.getByLabel('Descripción').fill(description)
  await dialog.getByRole('button', { name: 'Crear', exact: true }).click()
  await expect(page).toHaveURL(/\/calendars\/[0-9a-f-]{36}$/)
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible()
  if (settings) await openSettings(page)
}

const SECTION_PATHS = {
  'calendar-overlap': 'overlap',
  'calendar-availability': 'availability',
  'calendar-polls': 'polls',
  'calendar-activity': 'activity',
} as const

/** Abre una sección del calendario desde sus pestañas (bajo la cabecera, en todos los tamaños). */
export async function openCalendarSection(page: Page, testid: keyof typeof SECTION_PATHS) {
  await page.getByTestId('calendar-tabs').getByTestId(testid).click()
  await expect(page).toHaveURL(new RegExp(`/calendars/[0-9a-f-]{36}/${SECTION_PATHS[testid]}$`))
}

export async function openSettings(page: Page) {
  await page.getByTestId('calendar-settings').click()
  await expect(page).toHaveURL(/\/calendars\/[0-9a-f-]{36}\/settings$/)
  await expect(page.getByTestId('member-row').first()).toBeVisible()
}

export async function createInvitation(
  page: Page,
  role: 'Editor' | 'Solo lectura',
  email?: string,
) {
  const rows = page.getByTestId('invitation-row')
  const before = await rows.count()
  await page.getByRole('combobox', { name: 'Rol', exact: true }).click()
  await page.getByRole('option', { name: role }).click()
  if (email) await page.getByLabel('Email (opcional').fill(email)
  await page.getByRole('button', { name: 'Crear invitación' }).click()
  await expect(rows).toHaveCount(before + 1)
  return (await rows.last().getByTestId('invitation-link').innerText()).trim()
}

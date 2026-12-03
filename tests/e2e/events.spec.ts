import { expect, test, type Page } from '@playwright/test'
import { createCalendar, createInvitation, open, openSettings, registerAndLand } from './helpers'

const TZ = 'Europe/Madrid'

function calendarId(page: Page) {
  return /\/calendars\/([0-9a-f-]{36})/.exec(page.url())![1]!
}

async function seedEvent(page: Page, id: string, data: Record<string, unknown>) {
  const response = await page.request.post(`/api/calendars/${id}/events`, {
    data: { timezone: TZ, category: 'other', allDay: false, ...data },
  })
  expect(response.status()).toBe(201)
}

async function setup(page: Page, name = 'Plan') {
  await registerAndLand(page, 'Ana')
  await createCalendar(page, name, undefined, { settings: false })
  return calendarId(page)
}

const agenda = (id: string, date = '2030-06-15') => `/calendars/${id}?view=agenda&date=${date}`

test.describe('eventos', () => {
  test('crear, ver, editar y eliminar un evento', async ({ page }) => {
    const id = await setup(page)
    await open(page, `/calendars/${id}?view=day&date=2030-06-15`)

    await page.getByTestId('new-event').click()
    const form = page.getByRole('dialog')
    await form.getByLabel('Título').fill('Cena con amigos')
    await form.getByLabel('Inicio').fill('2030-06-15T21:00')
    await form.getByLabel('Fin').fill('2030-06-15T23:00')
    await form.getByLabel('Lugar (opcional)').fill('Casa de Marta')
    await form.getByRole('button', { name: 'Crear', exact: true }).click()
    await expect(page.getByText('Evento creado', { exact: true })).toBeVisible()

    const chip = page.getByTestId('event-chip').filter({ hasText: 'Cena con amigos' })
    await expect(chip).toBeVisible()
    await chip.click()
    const detail = page.getByTestId('event-detail')
    await expect(detail).toContainText('Casa de Marta')
    await expect(detail).toContainText('Creado por Ana')

    await page.getByTestId('event-edit').click()
    await page.getByRole('dialog').getByLabel('Título').fill('Cena de cumpleaños')
    await page.getByRole('dialog').getByRole('button', { name: 'Guardar' }).click()
    await expect(page.getByText('Evento actualizado', { exact: true })).toBeVisible()
    await expect(
      page.getByTestId('event-chip').filter({ hasText: 'Cena de cumpleaños' }),
    ).toBeVisible()

    await page.getByTestId('event-chip').filter({ hasText: 'Cena de cumpleaños' }).click()
    await page.getByTestId('event-delete').click()
    await page.getByRole('dialog').getByRole('button', { name: 'Eliminar' }).click()
    await expect(page.getByText('Evento eliminado', { exact: true })).toBeVisible()
    await expect(page.getByTestId('event-chip')).toHaveCount(0)
  })

  test('un evento de todo el día aparece en la agenda', async ({ page }) => {
    const id = await setup(page)
    await open(page, agenda(id))
    await page.getByTestId('new-event').click()
    const form = page.getByRole('dialog')
    await form.getByLabel('Título').fill('Vacaciones')
    await form.getByRole('switch', { name: 'Todo el día' }).click()
    await form.getByLabel('Inicio').fill('2030-06-16')
    await form.getByLabel('Fin').fill('2030-06-18')
    await form.getByRole('button', { name: 'Crear', exact: true }).click()

    const days = page.getByTestId('agenda-day')
    await expect(days).toHaveCount(3)
    await expect(days.first()).toContainText('Vacaciones')
    await expect(days.first()).toContainText('Todo el día')
  })

  test('valida que el fin sea posterior al inicio', async ({ page }) => {
    const id = await setup(page)
    await open(page, agenda(id))
    await page.getByTestId('new-event').click()
    const form = page.getByRole('dialog')
    await form.getByLabel('Título').fill('Imposible')
    await form.getByLabel('Inicio').fill('2030-06-15T10:00')
    await form.getByLabel('Fin').fill('2030-06-15T09:00')
    await form.getByRole('button', { name: 'Crear', exact: true }).click()
    await expect(form.getByText('El fin debe ser posterior al inicio')).toBeVisible()
  })

  test('cambia de vista y navega entre periodos', async ({ page }) => {
    const id = await setup(page)
    await seedEvent(page, id, {
      title: 'Reunión',
      start: '2030-06-01T10:00',
      end: '2030-06-01T11:00',
    })
    await open(page, `/calendars/${id}?view=month&date=2030-06-01`)

    const title = page.getByTestId('period-title')
    await expect(title).toHaveText(/junio de 2030/i)
    await expect(page.getByTestId('day-cell')).toHaveCount(35)
    await expect(page.getByTestId('view-month')).toHaveAttribute('aria-pressed', 'true')

    await page.getByTestId('nav-next').click()
    await expect(title).toHaveText(/julio de 2030/i)
    await page.getByTestId('nav-prev').click()
    await expect(title).toHaveText(/junio de 2030/i)

    await page.getByTestId('view-week').click()
    await expect(page).toHaveURL(/view=week/)
    await expect(page.getByTestId('time-column')).toHaveCount(7)
    await expect(page.getByTestId('event-chip').filter({ hasText: 'Reunión' })).toBeVisible()

    await page.getByTestId('view-day').click()
    await expect(page.getByTestId('time-column')).toHaveCount(1)

    await page.getByTestId('view-agenda').click()
    await expect(page.getByTestId('agenda-event').filter({ hasText: 'Reunión' })).toBeVisible()

    await page.getByTestId('nav-today').click()
    await expect(page).toHaveURL(new RegExp(`date=${new Date().getFullYear()}-`))
  })

  test('crea una serie diaria desde el formulario y muestra el resumen', async ({ page }) => {
    const id = await setup(page)
    await open(page, agenda(id))
    await page.getByTestId('new-event').click()
    const form = page.getByRole('dialog')
    await form.getByLabel('Título').fill('Gimnasio')
    await form.getByLabel('Inicio').fill('2030-06-15T18:00')
    await form.getByLabel('Fin').fill('2030-06-15T19:00')
    await form.getByTestId('repeat').click()
    await page.getByRole('option', { name: 'Todos los días' }).click()
    await form.getByTestId('repeat-end').click()
    await page.getByRole('option', { name: 'Tras un número de veces' }).click()
    await form.getByLabel('Repeticiones').fill('3')
    await form.getByRole('button', { name: 'Crear', exact: true }).click()

    const events = page.getByTestId('agenda-event').filter({ hasText: 'Gimnasio' })
    await expect(events).toHaveCount(3)
    await events.first().click()
    await expect(page.getByTestId('event-recurrence')).toContainText('Se repite cada 1 día')
    await expect(page.getByTestId('event-recurrence')).toContainText('3 veces')
  })

  test('editar y eliminar con alcance sobre una serie', async ({ page }) => {
    const id = await setup(page)
    await seedEvent(page, id, {
      title: 'Serie',
      start: '2030-06-15T10:00',
      end: '2030-06-15T11:00',
      recurrence: { freq: 'daily', interval: 1, count: 4 },
    })
    await open(page, agenda(id))
    const items = page.getByTestId('agenda-event')
    await expect(items).toHaveCount(4)

    // Solo este evento.
    await items.nth(1).click()
    await page.getByTestId('event-edit').click()
    const form = page.getByRole('dialog')
    await expect(form.getByRole('radio', { name: 'Solo este evento' })).toBeChecked()
    await form.getByLabel('Título').fill('Cambiado')
    await form.getByRole('button', { name: 'Guardar' }).click()
    await expect(page.getByText('Evento actualizado', { exact: true })).toBeVisible()
    await expect(items.filter({ hasText: 'Cambiado' })).toHaveCount(1)
    await expect(items.filter({ hasText: 'Serie' })).toHaveCount(3)

    // Este y los siguientes.
    await items.nth(2).click()
    await page.getByTestId('event-delete').click()
    await page.getByRole('radio', { name: 'Este y los siguientes' }).click()
    await page.getByTestId('scope-confirm').click()
    await expect(page.getByText('Evento eliminado', { exact: true })).toBeVisible()
    await expect(items).toHaveCount(2)

    // Solo este evento (la primera repetición).
    await items.first().click()
    await page.getByTestId('event-delete').click()
    await page.getByTestId('scope-confirm').click()
    await expect(items).toHaveCount(1)
    await expect(items.first()).toContainText('Cambiado')
  })

  test('una persona con permiso de lectura responde pero no edita', async ({ page, browser }) => {
    const id = await setup(page, 'Pareja')
    await seedEvent(page, id, { title: 'Cine', start: '2030-06-15T20:00', end: '2030-06-15T22:00' })
    await openSettings(page)
    const link = await createInvitation(page, 'Solo lectura')

    const guestContext = await browser.newContext({ locale: 'es-ES' })
    const guest = await guestContext.newPage()
    await registerAndLand(guest, 'Luis')
    await open(guest, new URL(link).pathname)
    await guest.getByRole('button', { name: 'Unirme al calendario' }).click()
    await expect(guest).toHaveURL(/\/calendars\/[0-9a-f-]{36}$/)
    await expect(guest.getByTestId('new-event')).toHaveCount(0)

    await open(guest, agenda(id))
    await guest.getByTestId('agenda-event').filter({ hasText: 'Cine' }).click()
    await expect(guest.getByTestId('event-edit')).toHaveCount(0)
    await guest.getByTestId('rsvp-going').click()
    await expect(guest.getByTestId('attendees')).toContainText('Luis — Voy')

    // Filtro por miembro: Luis no ha creado nada.
    await guest.keyboard.press('Escape')
    await guest.getByTestId('member-filter').click()
    await guest.getByRole('option', { name: 'Ana' }).click()
    await expect(guest.getByTestId('agenda-event').filter({ hasText: 'Cine' })).toBeVisible()
    await guest.getByTestId('member-filter').click()
    await guest.getByRole('option', { name: 'Mis eventos' }).click()
    await expect(guest.getByTestId('agenda-event')).toHaveCount(0)
    await guestContext.close()
  })
})

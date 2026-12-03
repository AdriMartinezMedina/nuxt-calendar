import { expect, test, type Browser, type Page } from '@playwright/test'
import {
  createCalendar,
  createInvitation,
  open,
  openCalendarSection,
  registerAndLand,
} from './helpers'

const NOTE = 'Dentista privado'

const localInput = (date: Date) => {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

async function setup(page: Page, browser: Browser) {
  await registerAndLand(page, 'Ana')
  await createCalendar(page, 'Disponibilidad')
  const link = await createInvitation(page, 'Solo lectura')
  const id = /\/calendars\/([0-9a-f-]{36})/.exec(page.url())![1]!
  const context = await browser.newContext({ locale: 'es-ES' })
  const guest = await context.newPage()
  await registerAndLand(guest, 'Pau')
  await open(guest, link)
  await guest.getByRole('button', { name: 'Unirme al calendario' }).click()
  await expect(guest).toHaveURL(/\/calendars\/[0-9a-f-]{36}$/)
  return { id, guest }
}

const memberChip = (page: Page, name: string) =>
  page.getByTestId('availability-member').filter({ hasText: name }).getByTestId('availability-chip')

test.describe('disponibilidad', () => {
  test('un lector fija su estado y los demás lo ven sin la nota', async ({ page, browser }) => {
    const { id, guest } = await setup(page, browser)

    // El acceso está en la cabecera del calendario.
    await open(page, `/calendars/${id}`)
    await openCalendarSection(page, 'calendar-availability')
    await expect(page).toHaveURL(new RegExp(`/calendars/${id}/availability$`))
    await expect(memberChip(page, 'Pau')).toHaveAttribute('data-status', 'available')

    // Pau (solo lectura) fija una franja personalizada con nota y una rápida.
    await open(guest, `/calendars/${id}/availability`)
    const start = new Date()
    start.setDate(start.getDate() + 2)
    start.setHours(10, 0, 0, 0)
    const end = new Date(start.getTime() + 60 * 60 * 1000)
    await guest.getByTestId('availability-start').fill(localInput(start))
    await guest.getByTestId('availability-end').fill(localInput(end))
    await guest.getByTestId('availability-note').fill(NOTE)
    await guest.getByTestId('availability-submit').click()
    await expect(guest.getByText('Disponibilidad actualizada', { exact: true })).toBeVisible()
    await expect(guest.getByTestId('availability-mine-note')).toHaveText(NOTE)

    await guest.getByTestId('quick-busy1h').click()
    await expect(memberChip(guest, 'Pau')).toHaveAttribute('data-status', 'busy')
    await expect(guest.getByTestId('availability-mine-item')).toHaveCount(2)

    // Ana ve el estado y el horario de Pau, pero nunca la nota.
    await open(page, `/calendars/${id}/availability`)
    await expect(memberChip(page, 'Pau')).toHaveAttribute('data-status', 'busy')
    await expect(page.getByTestId('availability-other-item')).toHaveCount(2)
    await expect(page.getByTestId('availability-others')).not.toContainText(NOTE)
    await expect(page.locator('body')).not.toContainText(NOTE)
    const api = await page.request.get(
      `/api/calendars/${id}/availability?from=${new Date().toISOString()}&to=${new Date(Date.now() + 5 * 864e5).toISOString()}`,
    )
    expect(api.status()).toBe(200)
    const body = await api.text()
    expect(body).not.toContain(NOTE)
    expect(JSON.parse(body).data).toHaveLength(2)

    // Pau puede quitar lo suyo con confirmación.
    await guest.getByTestId('availability-delete').last().click()
    await guest.getByRole('dialog').getByRole('button', { name: 'Eliminar', exact: true }).click()
    await expect(guest.getByText('Franja eliminada', { exact: true })).toBeVisible()
    await expect(guest.getByTestId('availability-mine-item')).toHaveCount(1)
    await expect(guest.getByTestId('availability-mine-note')).toHaveCount(0)
  })

  test('"No molestar hoy" prevalece y aparece en la actividad', async ({ page, browser }) => {
    const { id, guest } = await setup(page, browser)
    await open(guest, `/calendars/${id}/availability`)
    await guest.getByTestId('quick-busy3h').click()
    await expect(memberChip(guest, 'Pau')).toHaveAttribute('data-status', 'busy')
    await guest.getByTestId('quick-dndToday').click()
    await expect(memberChip(guest, 'Pau')).toHaveAttribute('data-status', 'dnd')
    await guest.getByTestId('quick-available').click()
    await expect(memberChip(guest, 'Pau')).toHaveAttribute('data-status', 'available')

    await open(page, `/calendars/${id}/activity`)
    await expect(
      page.getByTestId('activity-item').filter({ hasText: 'Pau marcó «No molestar»' }),
    ).toBeVisible()
  })

  test('API: autenticación, permisos y validaciones', async ({ page, browser, request }) => {
    const { id, guest } = await setup(page, browser)
    const from = new Date(Date.now() + 864e5)
    const to = new Date(from.getTime() + 36e5)
    const body = {
      status: 'busy',
      startsAt: from.toISOString(),
      endsAt: to.toISOString(),
      note: NOTE,
    }
    const url = `/api/calendars/${id}/availability`

    expect((await request.post(url, { data: body })).status()).toBe(401)
    expect((await request.get(`${url}?from=${body.startsAt}&to=${body.endsAt}`)).status()).toBe(401)
    expect((await request.delete(`${url}/${crypto.randomUUID()}`)).status()).toBe(401)

    const created = await page.request.post(url, { data: body })
    expect(created.status()).toBe(201)
    const block = (await created.json()).data
    expect(block.note).toBe(NOTE)

    // Un lector no puede borrar la franja ajena (403) y una inexistente da 404.
    expect((await guest.request.delete(`${url}/${block.id}`)).status()).toBe(403)
    expect((await guest.request.delete(`${url}/${crypto.randomUUID()}`)).status()).toBe(404)
    const seen = await guest.request.get(`${url}?from=${body.startsAt}&to=${body.endsAt}`)
    expect((await seen.json()).data[0]).toMatchObject({ id: block.id, status: 'busy', note: null })

    // Validaciones.
    expect(
      (await page.request.post(url, { data: { ...body, endsAt: body.startsAt } })).status(),
    ).toBe(422)
    expect((await page.request.post(url, { data: { ...body, status: 'away' } })).status()).toBe(422)
    expect(
      (await page.request.post(url, { data: { ...body, note: 'x'.repeat(81) } })).status(),
    ).toBe(422)
    const tooLong = new Date(from.getTime() + 32 * 864e5).toISOString()
    expect((await page.request.post(url, { data: { ...body, endsAt: tooLong } })).status()).toBe(
      422,
    )
    expect((await page.request.get(`${url}?from=foo&to=bar`)).status()).toBe(422)

    // Un usuario ajeno al calendario recibe 404.
    const strangerContext = await browser.newContext({ locale: 'es-ES' })
    const stranger = await strangerContext.newPage()
    await registerAndLand(stranger, 'Eva')
    expect(
      (await stranger.request.get(`${url}?from=${body.startsAt}&to=${body.endsAt}`)).status(),
    ).toBe(404)
    expect((await stranger.request.post(url, { data: body })).status()).toBe(404)
    expect((await stranger.request.delete(`${url}/${block.id}`)).status()).toBe(404)

    // El autor borra la suya.
    expect((await page.request.delete(`${url}/${block.id}`)).status()).toBe(200)
  })
})

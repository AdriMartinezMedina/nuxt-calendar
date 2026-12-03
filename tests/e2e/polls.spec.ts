import { expect, test, type Browser, type Page } from '@playwright/test'
import {
  createCalendar,
  createInvitation,
  open,
  openCalendarSection,
  registerAndLand,
} from './helpers'

const slot = (day: number) => ({
  startsAt: `2030-06-${String(day).padStart(2, '0')}T18:00:00Z`,
  endsAt: `2030-06-${String(day).padStart(2, '0')}T20:00:00Z`,
})
const planBody = (title = 'Cena de equipo') => ({
  title,
  timezone: 'Europe/Madrid',
  options: [slot(10), slot(11), slot(12)],
})

async function setup(
  page: Page,
  browser: Browser,
  role: 'Editor' | 'Solo lectura' = 'Solo lectura',
) {
  await registerAndLand(page, 'Ana')
  await createCalendar(page, 'Planes')
  const link = await createInvitation(page, role)
  const id = /\/calendars\/([0-9a-f-]{36})/.exec(page.url())![1]!
  const context = await browser.newContext({ locale: 'es-ES' })
  const guest = await context.newPage()
  await registerAndLand(guest, 'Pau')
  await open(guest, link)
  await guest.getByRole('button', { name: 'Unirme al calendario' }).click()
  await expect(guest).toHaveURL(/\/calendars\/[0-9a-f-]{36}$/)
  return { id, guest, context }
}

test.describe('planes con votación', () => {
  test('A propone un plan, B vota, A confirma y el evento aparece en el calendario', async ({
    page,
    browser,
  }) => {
    const { id, guest, context } = await setup(page, browser)

    await open(page, `/calendars/${id}`)
    await openCalendarSection(page, 'calendar-polls')
    await expect(page).toHaveURL(new RegExp(`/calendars/${id}/polls$`))
    await expect(page.getByTestId('polls-empty')).toBeVisible()

    await page.getByTestId('poll-new').click()
    const dialog = page.getByRole('dialog')
    await dialog.getByTestId('poll-title').fill('Cena de equipo')
    await dialog.getByTestId('poll-location').fill('Casa de Ana')
    await dialog.getByTestId('poll-option-add').click()
    await expect(dialog.getByTestId('poll-option-row')).toHaveCount(3)
    await dialog.getByTestId('poll-submit').click()
    await expect(page).toHaveURL(new RegExp(`/calendars/${id}/polls/[0-9a-f-]{36}$`))
    await expect(page.getByRole('heading', { name: 'Cena de equipo', level: 1 })).toBeVisible()
    await expect(page.getByTestId('poll-option')).toHaveCount(3)
    await expect(page.getByTestId('poll-missing')).toContainText('Ana')
    const detailUrl = page.url()

    // Pau (solo lectura) vota, pero no puede confirmar ni gestionar el plan.
    await open(guest, `/calendars/${id}/polls`)
    await expect(guest.getByTestId('poll-new')).toHaveCount(0)
    await guest.getByTestId('poll-item').click()
    await expect(guest.getByTestId('poll-option')).toHaveCount(3)
    await expect(guest.getByTestId('poll-confirm')).toHaveCount(0)
    await expect(guest.getByTestId('poll-delete')).toHaveCount(0)
    const second = guest.getByTestId('poll-option').nth(1)
    await second.getByTestId('vote-yes').click()
    await expect(guest.getByText('Voto guardado', { exact: true }).first()).toBeVisible()
    await expect(second.getByTestId('vote-yes')).toHaveAttribute('aria-pressed', 'true')
    await second.getByTestId('vote-maybe').click()
    await expect(second.getByTestId('vote-maybe')).toHaveAttribute('aria-pressed', 'true')
    await expect(second.getByTestId('vote-yes')).toHaveAttribute('aria-pressed', 'false')
    await second.getByTestId('vote-yes').click()
    await expect(second.getByTestId('vote-yes')).toHaveAttribute('aria-pressed', 'true')

    // Ana ve el voto, la mejor opción y confirma.
    await open(page, detailUrl)
    await expect(page.getByTestId('poll-missing')).toContainText('Faltan por votar: Ana')
    const best = page.getByTestId('poll-option').nth(1)
    await expect(best).toHaveAttribute('data-best', 'true')
    await expect(best.getByTestId('poll-best')).toBeVisible()
    await expect(best.getByTestId('poll-counts')).toContainText('1 sí')
    await best.getByTestId('poll-confirm').click()
    await page.getByRole('dialog').getByRole('button', { name: 'Confirmar esta fecha' }).click()
    await expect(page.getByTestId('poll-confirmed')).toBeVisible()
    await expect(page.getByTestId('poll-status')).toHaveAttribute('data-status', 'confirmed')
    await expect(page.getByTestId('vote-yes')).toHaveCount(0)

    await page.getByTestId('poll-view-event').click()
    await expect(page.getByText('Cena de equipo').first()).toBeVisible()
    // Las opciones del formulario parten de hoy: el evento debe empezar en la opción confirmada (la segunda).
    const pollId = /\/polls\/([0-9a-f-]{36})$/.exec(detailUrl)![1]!
    const poll = (await (await page.request.get(`/api/calendars/${id}/polls/${pollId}`)).json())
      .data as {
      eventId: string
      confirmedOptionId: string
      options: { id: string; startsAt: string }[]
    }
    const confirmedStart = poll.options.find(
      (option) => option.id === poll.confirmedOptionId,
    )!.startsAt
    const from = new Date(Date.now() - 864e5).toISOString()
    const to = new Date(Date.now() + 30 * 864e5).toISOString()
    const events = await page.request.get(`/api/calendars/${id}/events?from=${from}&to=${to}`)
    const list = (await events.json()).data as {
      id: string
      title: string
      startsAt: string
      attendees: { name: string; status: string }[]
    }[]
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({ id: poll.eventId, title: 'Cena de equipo' })
    expect(new Date(list[0]!.startsAt).getTime()).toBe(new Date(confirmedStart).getTime())
    expect(list[0]!.attendees).toEqual([
      expect.objectContaining({ name: expect.stringContaining('Pau'), status: 'going' }),
    ])

    // Un plan confirmado no admite más votos.
    await open(guest, detailUrl)
    await expect(guest.getByTestId('vote-yes')).toHaveCount(0)
    await context.close()
  })

  test('cancelar un plan lo cierra a los votos y el creador puede borrarlo', async ({
    page,
    browser,
  }) => {
    const { id, guest, context } = await setup(page, browser)
    const created = await page.request.post(`/api/calendars/${id}/polls`, { data: planBody() })
    expect(created.status()).toBe(201)
    const poll = (await created.json()).data as { id: string }

    await open(page, `/calendars/${id}/polls/${poll.id}`)
    await page.getByTestId('poll-cancel').click()
    await page.getByRole('dialog').getByRole('button', { name: 'Cancelar plan' }).click()
    await expect(page.getByTestId('poll-status')).toHaveAttribute('data-status', 'cancelled')

    await open(guest, `/calendars/${id}/polls/${poll.id}`)
    await expect(guest.getByTestId('poll-status')).toHaveAttribute('data-status', 'cancelled')
    await expect(guest.getByTestId('vote-yes')).toHaveCount(0)

    await page.getByTestId('poll-delete').click()
    await page.getByRole('dialog').getByRole('button', { name: 'Eliminar plan' }).click()
    await expect(page).toHaveURL(new RegExp(`/calendars/${id}/polls$`))
    await expect(page.getByTestId('polls-empty')).toBeVisible()
    await context.close()
  })

  test('el formulario rechaza fechas pasadas', async ({ page }) => {
    await registerAndLand(page, 'Ana')
    await createCalendar(page, 'Validación', undefined, { settings: false })
    await page.getByTestId('calendar-more').click()
    await page.getByRole('menuitem', { name: 'Planes', exact: true }).click()
    await page.getByTestId('poll-new').click()
    const dialog = page.getByRole('dialog')
    await dialog.getByTestId('poll-submit').click()
    await expect(dialog.getByText('Este campo es obligatorio')).toBeVisible()
    await dialog.getByTestId('poll-title').fill('Pasado')
    await dialog.getByTestId('poll-option-start').first().fill('2020-01-01T10:00')
    await dialog.getByTestId('poll-option-end').first().fill('2020-01-01T11:00')
    await dialog.getByTestId('poll-submit').click()
    await expect(dialog.getByRole('alert')).toContainText('Revisa las fechas')
  })
})

test.describe('API de planes', () => {
  test('401 sin sesión, 403 de un lector al crear, 404 y 422', async ({
    page,
    browser,
    playwright,
    baseURL,
  }) => {
    const { id, guest, context } = await setup(page, browser)
    const anon = await playwright.request.newContext({ baseURL })
    expect((await anon.get(`/api/calendars/${id}/polls`)).status()).toBe(401)
    expect((await anon.post(`/api/calendars/${id}/polls`, { data: planBody() })).status()).toBe(401)
    await anon.dispose()

    const forbidden = await guest.request.post(`/api/calendars/${id}/polls`, { data: planBody() })
    expect(forbidden.status()).toBe(403)

    const created = await page.request.post(`/api/calendars/${id}/polls`, { data: planBody() })
    expect(created.status()).toBe(201)
    const poll = (await created.json()).data as { id: string; options: { id: string }[] }
    const base = `/api/calendars/${id}/polls/${poll.id}`

    // El lector sí vota, pero no confirma, edita ni borra.
    const vote = await guest.request.put(`${base}/votes`, {
      data: { votes: [{ optionId: poll.options[0]!.id, vote: 'yes' }] },
    })
    expect(vote.status()).toBe(200)
    expect(
      (
        await guest.request.post(`${base}/confirm`, { data: { optionId: poll.options[0]!.id } })
      ).status(),
    ).toBe(403)
    expect((await guest.request.patch(base, { data: { title: 'x' } })).status()).toBe(403)
    expect((await guest.request.delete(base)).status()).toBe(403)

    expect(
      (
        await page.request.get(`/api/calendars/${id}/polls/00000000-0000-4000-8000-000000000000`)
      ).status(),
    ).toBe(404)
    expect(
      (
        await page.request.get(`/api/calendars/00000000-0000-4000-8000-000000000000/polls`)
      ).status(),
    ).toBe(404)

    const tooFew = await page.request.post(`/api/calendars/${id}/polls`, {
      data: { ...planBody(), options: [slot(10)] },
    })
    expect(tooFew.status()).toBe(422)
    expect(
      (
        await page.request.post(`/api/calendars/${id}/polls`, {
          data: { ...planBody(), title: '' },
        })
      ).status(),
    ).toBe(422)
    expect(
      (
        await page.request.post(`/api/calendars/${id}/polls`, {
          data: { ...planBody(), options: [slot(10), slot(10)] },
        })
      ).status(),
    ).toBe(422)
    expect((await page.request.put(`${base}/votes`, { data: { votes: [] } })).status()).toBe(422)
    expect(
      (
        await page.request.put(`${base}/votes`, {
          data: { votes: [{ optionId: '00000000-0000-4000-8000-000000000000', vote: 'yes' }] },
        })
      ).status(),
    ).toBe(422)

    // Confirmar dos veces: la segunda se rechaza.
    expect(
      (
        await page.request.post(`${base}/confirm`, { data: { optionId: poll.options[0]!.id } })
      ).status(),
    ).toBe(200)
    const again = await page.request.post(`${base}/confirm`, {
      data: { optionId: poll.options[1]!.id },
    })
    expect(again.status()).toBe(409)
    expect((await again.json()).data.code).toBe('poll_not_open')
    await context.close()
  })

  test('un usuario ajeno al calendario recibe 404', async ({ page, browser }) => {
    await registerAndLand(page, 'Ana')
    await createCalendar(page, 'Privado', undefined, { settings: false })
    const id = /\/calendars\/([0-9a-f-]{36})/.exec(page.url())![1]!
    const created = await page.request.post(`/api/calendars/${id}/polls`, { data: planBody() })
    const poll = (await created.json()).data as { id: string; options: { id: string }[] }

    const context = await browser.newContext({ locale: 'es-ES' })
    const outsider = await context.newPage()
    await registerAndLand(outsider, 'Intruso')
    expect((await outsider.request.get(`/api/calendars/${id}/polls`)).status()).toBe(404)
    expect((await outsider.request.get(`/api/calendars/${id}/polls/${poll.id}`)).status()).toBe(404)
    expect(
      (
        await outsider.request.put(`/api/calendars/${id}/polls/${poll.id}/votes`, {
          data: { votes: [{ optionId: poll.options[0]!.id, vote: 'yes' }] },
        })
      ).status(),
    ).toBe(404)
    await context.close()
  })
})

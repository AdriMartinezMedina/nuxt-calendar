import { expect, test, type Browser, type Page } from '@playwright/test'
import {
  createCalendar,
  createInvitation,
  open,
  openCalendarSection,
  registerAndLand,
} from './helpers'

const SECRET = 'Dentista secreto de Ana'
const FROM = '2030-06-10'
const TO = '2030-06-12'
const QUERY = `from=${FROM}&to=${TO}&duration=120&tz=Europe/Madrid`

async function setup(
  page: Page,
  browser: Browser,
  role: 'Editor' | 'Solo lectura' = 'Solo lectura',
) {
  await registerAndLand(page, 'Ana')
  await createCalendar(page, 'Huecos')
  const link = await createInvitation(page, role)
  const id = /\/calendars\/([0-9a-f-]{36})/.exec(page.url())![1]!
  const context = await browser.newContext({ locale: 'es-ES' })
  const guest = await context.newPage()
  await registerAndLand(guest, 'Pau')
  await open(guest, link)
  await guest.getByRole('button', { name: 'Unirme al calendario' }).click()
  await expect(guest).toHaveURL(/\/calendars\/[0-9a-f-]{36}$/)
  return { id, guest }
}

async function prepareSchedules(page: Page, id: string) {
  const members = (await (await page.request.get(`/api/calendars/${id}/members`)).json()).data as {
    userId: string
    name: string
  }[]
  const pau = members.find((m) => m.name === 'Pau')!.userId
  const template = async (body: Record<string, unknown>) => {
    const res = await page.request.post(`/api/calendars/${id}/shift-templates`, {
      data: { color: '#3b82f6', ...body },
    })
    expect(res.status()).toBe(201)
    return (await res.json()).data.id as string
  }
  const evening = await template({ name: 'Tarde', code: 'T', startTime: '14:00', endTime: '22:00' })
  const off = await template({ name: 'Libre', code: 'L', blocksTime: false })
  const assign = async (date: string, templateId: string) => {
    const res = await page.request.put(`/api/calendars/${id}/shifts`, {
      data: { userId: pau, assignments: [{ date, templateId }] },
    })
    expect(res.status()).toBe(200)
  }
  await assign('2030-06-10', off)
  await assign('2030-06-11', evening)
  const event = await page.request.post(`/api/calendars/${id}/events`, {
    data: {
      title: SECRET,
      description: 'Revisión confidencial',
      allDay: false,
      start: '2030-06-10T08:00',
      end: '2030-06-10T12:00',
      timezone: 'Europe/Madrid',
      private: true,
    },
  })
  expect(event.status()).toBe(201)
}

const slotDays = (page: Page) =>
  page
    .getByTestId('overlap-slot')
    .evaluateAll((items) =>
      items.map((item) => (item as HTMLElement).dataset.start!.slice(0, 10)).sort(),
    )

async function search(page: Page, from = FROM, to = TO) {
  await page.getByTestId('overlap-from').fill(from)
  await page.getByTestId('overlap-to').fill(to)
  await page.getByTestId('overlap-search').click()
}

test.describe('¿cuándo coincidimos?', () => {
  test('API: huecos comunes sin filtrar contenido y con permisos y validaciones', async ({
    page,
    browser,
    request,
  }) => {
    const { id, guest } = await setup(page, browser)
    await prepareSchedules(page, id)

    // Un lector también puede consultar; solo ve horarios.
    const res = await guest.request.get(`/api/calendars/${id}/free-slots?${QUERY}`)
    expect(res.status()).toBe(200)
    const text = await res.text()
    for (const leaked of [SECRET, 'confidencial']) expect(text).not.toContain(leaked)
    const { slots, memberIds } = JSON.parse(text).data as {
      slots: { startsAt: string; endsAt: string; score: number }[]
      memberIds: string[]
    }
    expect(memberIds).toHaveLength(2)
    // 10/6 12–22 (Ana ocupada por la mañana), 11/6 08–14 (Pau de tarde) y 12/6 08–22.
    expect(slots.map((s) => [s.startsAt, s.endsAt]).sort()).toEqual([
      ['2030-06-10T10:00:00.000Z', '2030-06-10T20:00:00.000Z'],
      ['2030-06-11T06:00:00.000Z', '2030-06-11T12:00:00.000Z'],
      ['2030-06-12T06:00:00.000Z', '2030-06-12T20:00:00.000Z'],
    ])
    expect(slots.every((s) => s.score >= 0 && s.score <= 100)).toBe(true)

    // 401, 404, 422.
    expect((await request.get(`/api/calendars/${id}/free-slots?${QUERY}`)).status()).toBe(401)
    const stranger = await browser.newContext({ locale: 'es-ES' })
    const outsider = await stranger.newPage()
    await registerAndLand(outsider, 'Intruso')
    expect((await outsider.request.get(`/api/calendars/${id}/free-slots?${QUERY}`)).status()).toBe(
      404,
    )
    expect(
      (
        await page.request.get(`/api/calendars/${crypto.randomUUID()}/free-slots?${QUERY}`)
      ).status(),
    ).toBe(404)
    const invalid = await page.request.get(
      `/api/calendars/${id}/free-slots?from=${FROM}&to=2030-08-01&duration=120`,
    )
    expect(invalid.status()).toBe(422)
    expect((await invalid.json()).data.code).toBe('invalid_free_slots')
    const base = `/api/calendars/${id}/free-slots?from=${FROM}&to=${TO}`
    for (const bad of [
      'duration=10',
      'duration=999',
      'duration=120&windowStart=22:00&windowEnd=08:00',
      'duration=120&tz=Mars/Base',
    ]) {
      expect((await page.request.get(`${base}&${bad}`)).status()).toBe(422)
    }
    const member = await page.request.get(
      `/api/calendars/${id}/free-slots?${QUERY}&members=${crypto.randomUUID()}`,
    )
    expect(member.status()).toBe(404)
  })

  test('muestra los huecos, filtra por miembro y crea el evento con un clic', async ({
    page,
    browser,
  }) => {
    const { id } = await setup(page, browser, 'Editor')
    await prepareSchedules(page, id)

    await open(page, `/calendars/${id}`)
    await openCalendarSection(page, 'calendar-overlap')
    await expect(page).toHaveURL(new RegExp(`/calendars/${id}/overlap$`))
    await expect(page.getByRole('heading', { name: /Cuándo coincidimos/, level: 1 })).toBeVisible()
    await expect(page.getByTestId('overlap-member')).toHaveCount(2)

    await search(page)
    await expect(page.getByTestId('overlap-slot')).toHaveCount(3)
    expect(await slotDays(page)).toEqual(['2030-06-10', '2030-06-11', '2030-06-12'])
    await expect(page.locator('body')).not.toContainText(SECRET)

    // Solo Ana (sin los turnos de Pau): el día 11 queda libre entero.
    await page.getByRole('checkbox', { name: /Pau/ }).uncheck()
    await page.getByTestId('overlap-search').click()
    await expect(page.getByTestId('overlap-slot')).toHaveCount(3)

    // Un clic: abre el formulario con el hueco propuesto precargado.
    const first = page.getByTestId('overlap-slot').first()
    const start = (await first.getAttribute('data-start'))!
    await first.getByTestId('overlap-create').click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByLabel('Título')).toBeVisible()
    const values = await Promise.all([
      dialog.getByLabel('Inicio').inputValue(),
      dialog.getByLabel('Fin').inputValue(),
    ])
    const [from, to] = await page.evaluate(
      ([a, b]) => [new Date(a!).getTime(), new Date(b!).getTime()],
      values,
    )
    expect(to! - from!).toBe(2 * 60 * 60 * 1000)
    expect(from).toBe(new Date(start).getTime())
    await dialog.getByLabel('Título').fill('Cena juntos')
    await dialog.getByRole('button', { name: 'Crear', exact: true }).click()
    await expect(page.getByText('Evento creado', { exact: true })).toBeVisible()

    const events = await page.request.get(
      `/api/calendars/${id}/events?from=2030-06-09T00:00:00Z&to=2030-06-14T00:00:00Z`,
    )
    const created = ((await events.json()).data as { title: string; startsAt: string }[]).find(
      (e) => e.title === 'Cena juntos',
    )
    expect(new Date(created!.startsAt).toISOString()).toBe(new Date(start).toISOString())
  })

  test.describe('estados', () => {
    test.use({ serviceWorkers: 'block' })
    test('vacío, validación y error', async ({ page, browser }) => {
      const { id } = await setup(page, browser)
      let fail = false
      await page.route(/free-slots/, (route) =>
        fail
          ? route.fulfill({
              status: 500,
              contentType: 'application/json',
              body: '{"statusCode":500}',
            })
          : route.continue(),
      )
      await open(page, `/calendars/${id}/overlap`)
      await page.getByTestId('overlap-window-start').fill('10:00')
      await page.getByTestId('overlap-window-end').fill('11:00')
      await search(page)
      await expect(page.getByTestId('overlap-empty')).toContainText('No hay huecos comunes')

      await page.getByTestId('overlap-window-end').fill('09:00')
      await expect(page.getByTestId('overlap-form-error')).toBeVisible()
      await expect(page.getByTestId('overlap-search')).toBeDisabled()
      await page.getByTestId('overlap-window-end').fill('20:00')

      fail = true
      await page.getByTestId('overlap-search').click()
      await expect(page.getByRole('button', { name: 'Reintentar' })).toBeVisible()
    })
  })

  test('un lector ve los huecos pero no puede crear eventos', async ({ page, browser }) => {
    const { id, guest } = await setup(page, browser)
    await open(guest, `/calendars/${id}/overlap`)
    await search(guest, '2030-06-10', '2030-06-10')
    await expect(guest.getByTestId('overlap-slot')).toHaveCount(1)
    await expect(guest.getByTestId('overlap-create')).toHaveCount(0)
  })
})

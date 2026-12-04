import { expect, test, type Page } from '@playwright/test'
import { createCalendar, open, registerAndLand } from './helpers'

const VIEWPORTS = [
  { name: '320px', width: 320, height: 640 },
  { name: '768px', width: 768, height: 1024 },
  { name: '1440px', width: 1440, height: 900 },
]

async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow).toBeLessThanOrEqual(0)
}

for (const viewport of VIEWPORTS) {
  test(`sin scroll horizontal en ${viewport.name}`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height })

    await open(page, '/')
    await expectNoHorizontalOverflow(page)
    await open(page, '/login')
    await expectNoHorizontalOverflow(page)
    await open(page, '/register')
    await expectNoHorizontalOverflow(page)

    await registerAndLand(page, 'Ana con un nombre bastante largo para forzar el desbordamiento')
    await expectNoHorizontalOverflow(page)
    await createCalendar(page, 'Un calendario con un nombre muy largo para comprobar el truncado')
    await expectNoHorizontalOverflow(page)
  })

  test(`vistas del calendario sin scroll horizontal en ${viewport.name}`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height })
    await registerAndLand(page, 'Ana')
    await createCalendar(page, 'Vistas', undefined, { settings: false })
    const id = /\/calendars\/([0-9a-f-]{36})/.exec(page.url())![1]
    const created = await page.request.post(`/api/calendars/${id}/events`, {
      data: {
        title: 'Un evento con un título bastante largo para comprobar el truncado',
        allDay: false,
        start: '2030-06-15T10:00',
        end: '2030-06-15T11:00',
        timezone: 'Europe/Madrid',
      },
    })
    expect(created.status()).toBe(201)

    for (const view of ['month', 'week', 'day', 'agenda']) {
      await open(page, `/calendars/${id}?view=${view}&date=2030-06-15`)
      await expect(page.getByTestId('calendar-toolbar')).toBeVisible()
      await expectNoHorizontalOverflow(page)
    }
    await open(page, `/calendars/${id}/shifts?date=2030-06-15`)
    await expect(page.getByTestId('shift-toolbar')).toBeVisible()
    await expectNoHorizontalOverflow(page)
    await open(page, `/calendars/${id}/activity`)
    await expect(page.getByTestId('activity-item').first()).toBeVisible()
    await expectNoHorizontalOverflow(page)
    await open(page, `/calendars/${id}/availability`)
    await expect(page.getByTestId('availability-form')).toBeVisible()
    await expectNoHorizontalOverflow(page)
    await open(page, `/calendars/${id}/overlap`)
    await expect(page.getByTestId('overlap-slot').first()).toBeVisible()
    await expectNoHorizontalOverflow(page)
    const poll = await page.request.post(`/api/calendars/${id}/polls`, {
      data: {
        title:
          'Un plan con un título bastante largo para comprobar el truncado y el desbordamiento',
        timezone: 'Europe/Madrid',
        options: [
          { startsAt: '2030-06-10T18:00:00Z', endsAt: '2030-06-10T20:00:00Z' },
          { startsAt: '2030-06-11T18:00:00Z', endsAt: '2030-06-11T20:00:00Z' },
          { startsAt: '2030-06-12T18:00:00Z', endsAt: '2030-06-12T20:00:00Z' },
        ],
      },
    })
    expect(poll.status()).toBe(201)
    const pollId = ((await poll.json()).data as { id: string }).id
    await open(page, `/calendars/${id}/polls`)
    await expect(page.getByTestId('poll-item').first()).toBeVisible()
    await expectNoHorizontalOverflow(page)
    await open(page, `/calendars/${id}/polls/${pollId}`)
    await expect(page.getByTestId('poll-option').first()).toBeVisible()
    await expectNoHorizontalOverflow(page)
    await open(page, `/calendars/${id}`)
    await expect(page.getByTestId('calendar-tabs')).toBeVisible()
    await expectNoHorizontalOverflow(page)
  })
}

test('los controles táctiles principales miden al menos 44px en móvil', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 })
  await registerAndLand(page)
  const box = await page.getByRole('button', { name: 'Nuevo calendario' }).first().boundingBox()
  expect(box!.height).toBeGreaterThanOrEqual(44)
  await createCalendar(page, 'Casa', undefined, { settings: false })
  for (const mode of ['month', 'week', 'day', 'agenda']) {
    const view = await page.getByTestId(`view-${mode}`).boundingBox()
    expect(view!.height).toBeGreaterThanOrEqual(44)
  }
})

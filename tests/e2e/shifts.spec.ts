import { expect, test, type Page } from '@playwright/test'
import { createCalendar, open, registerAndLand } from './helpers'

async function setup(page: Page) {
  await registerAndLand(page, 'Ana')
  await createCalendar(page, 'Turnos', undefined, { settings: false })
  const id = /\/calendars\/([0-9a-f-]{36})/.exec(page.url())![1]
  await open(page, `/calendars/${id}/shifts?date=2030-06-15`)
  return id!
}

async function createDefaults(page: Page) {
  await page.getByTestId('shift-templates-open').click()
  await page.getByTestId('shift-defaults').click()
  await expect(page.getByTestId('shift-template')).toHaveCount(5)
  await page.keyboard.press('Escape')
}

test.describe('turnos', () => {
  test('crea plantillas habituales y pinta un día', async ({ page }) => {
    await setup(page)
    await createDefaults(page)
    await page.getByTestId('brush-M').click()
    await page.locator('[data-testid="shift-day"][data-date="2030-06-10"]').click()
    await expect(
      page
        .locator('[data-testid="shift-day"][data-date="2030-06-10"]')
        .locator('[data-testid="shift-chip"][data-code="M"]'),
    ).toBeVisible()
    await page.reload()
    await expect(
      page
        .locator('[data-testid="shift-day"][data-date="2030-06-10"]')
        .locator('[data-testid="shift-chip"][data-code="M"]'),
    ).toBeVisible()
  })

  test('aplica un patrón cíclico y muestra la continuación nocturna', async ({ page }) => {
    await setup(page)
    await createDefaults(page)
    await page.getByTestId('shift-pattern-open').click()
    await page.getByTestId('pattern-text').fill('1M-1N-1L')
    await page.getByTestId('pattern-from').fill('2030-06-03')
    await page.getByTestId('pattern-to').fill('2030-06-05')
    await page.getByTestId('pattern-apply').click()
    const day = (d: string) => page.locator(`[data-testid="shift-day"][data-date="${d}"]`)
    await expect(day('2030-06-04').locator('[data-code="N"]').first()).toBeVisible()
    await expect(day('2030-06-05').getByTestId('shift-continuation')).toBeVisible()
  })

  test('rechaza códigos desconocidos en el patrón', async ({ page }) => {
    await setup(page)
    await createDefaults(page)
    await page.getByTestId('shift-pattern-open').click()
    await page.getByTestId('pattern-text').fill('2Z')
    await expect(page.getByTestId('pattern-apply')).toBeDisabled()
  })

  test('API: permisos y validaciones', async ({ page, request }) => {
    const id = await setup(page)
    const res = await page.request.post(`/api/calendars/${id}/shift-templates`, {
      data: { name: 'Mañana', code: 'M', color: '#3b82f6', startTime: '06:00', endTime: '14:00' },
    })
    expect(res.status()).toBe(201)
    const dup = await page.request.post(`/api/calendars/${id}/shift-templates`, {
      data: { name: 'Otra', code: 'm', color: '#3b82f6', startTime: null, endTime: null },
    })
    expect(dup.status()).toBe(409)
    const bad = await page.request.get(`/api/calendars/${id}/shifts?from=foo&to=bar`)
    expect(bad.status()).toBe(422)
    const anon = await request.get(`/api/calendars/${id}/shifts?from=2030-06-01&to=2030-06-30`)
    expect(anon.status()).toBe(401)
  })
})

test.describe('capa de turnos en el calendario', () => {
  async function seed(page: Page) {
    const id = await setup(page)
    const members = (await (await page.request.get(`/api/calendars/${id}/members`)).json()).data
    const create = async (
      name: string,
      code: string,
      startTime: string | null,
      endTime: string | null,
    ) =>
      (
        await (
          await page.request.post(`/api/calendars/${id}/shift-templates`, {
            data: { name, code, color: '#3b82f6', startTime, endTime },
          })
        ).json()
      ).data.id as string
    const night = await create('Noche', 'N', '22:00', '06:00')
    const off = await create('Libre', 'L', null, null)
    const res = await page.request.put(`/api/calendars/${id}/shifts`, {
      data: {
        userId: members[0].userId,
        assignments: [
          { date: '2030-06-12', templateId: night },
          { date: '2030-06-14', templateId: off },
        ],
      },
    })
    expect(res.status()).toBe(200)
    return id
  }

  test('el mes muestra una franja por turno, con la continuación nocturna, y se puede ocultar', async ({
    page,
  }) => {
    const id = await seed(page)
    await open(page, `/calendars/${id}?view=month&date=2030-06-15`)
    const cell = (d: string) => page.locator(`[data-testid="day-cell"][data-date="${d}"]`)
    await expect(
      cell('2030-06-12').locator('[data-testid="shift-band"][data-code="N"]'),
    ).toHaveCount(1)
    await expect(
      cell('2030-06-13').locator('[data-testid="shift-band"][data-code="N"]'),
    ).toHaveCount(1)
    await expect(
      cell('2030-06-14').locator('[data-testid="shift-band"][data-code="L"]'),
    ).toHaveCount(1)
    await expect(cell('2030-06-15').getByTestId('shift-band')).toHaveCount(0)
    await page.getByTestId('shifts-toggle').click()
    await expect(page.getByTestId('shift-band')).toHaveCount(0)
  })

  test('la semana pinta la franja horaria y los turnos de día completo', async ({ page }) => {
    const id = await seed(page)
    await open(page, `/calendars/${id}?view=week&date=2030-06-12`)
    const col = (d: string) => page.locator(`[data-testid="time-column"][data-date="${d}"]`)
    await expect(
      col('2030-06-12').locator('[data-testid="shift-band"][data-code="N"]'),
    ).toHaveCount(1)
    await expect(
      col('2030-06-13').locator('[data-testid="shift-band"][data-continuation="true"]'),
    ).toHaveCount(1)
    await expect(page.locator('[data-testid="shift-band"][data-code="L"]')).toHaveCount(1)
  })
})

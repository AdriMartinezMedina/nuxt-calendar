import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { createCalendar, open, registerAndLand } from './helpers'

/** Auditoría WCAG 2.1 AA con axe: no se admiten infracciones graves ni críticas. */
async function expectNoSeriousViolations(page: Page, label: string) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    // Indicador de las herramientas de desarrollo de Nuxt: no forma parte de la aplicación.
    .exclude('#nuxt-devtools-container')
    .analyze()
  const serious = violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => ({
      page: label,
      id: v.id,
      impact: v.impact,
      targets: v.nodes.slice(0, 5).map((n) => n.target.join(' ')),
      details: v.nodes.slice(0, 3).map((n) => n.failureSummary?.replace(/\s+/g, ' ')),
    }))
  expect.soft(serious, JSON.stringify(serious, null, 2)).toEqual([])
}

/** Espera a que termine la animación de apertura del diálogo: a mitad, los colores aún se mezclan. */
async function settleDialog(page: Page) {
  await page
    .getByRole('dialog')
    .evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)))
}

async function setupCalendar(page: Page) {
  await registerAndLand(page, 'Ana')
  await createCalendar(page, 'Casa', 'Calendario compartido', { settings: false })
  const id = /\/calendars\/([0-9a-f-]{36})/.exec(page.url())![1]!
  const event = await page.request.post(`/api/calendars/${id}/events`, {
    data: {
      title: 'Cena con amigos',
      allDay: false,
      start: '2030-06-15T21:00',
      end: '2030-06-15T23:00',
      location: 'La Lonja',
      timezone: 'Europe/Madrid',
    },
  })
  expect(event.status()).toBe(201)
  const poll = await page.request.post(`/api/calendars/${id}/polls`, {
    data: {
      title: 'Comida familiar',
      timezone: 'Europe/Madrid',
      options: [
        { startsAt: '2030-06-10T12:00:00Z', endsAt: '2030-06-10T15:00:00Z' },
        { startsAt: '2030-06-11T12:00:00Z', endsAt: '2030-06-11T15:00:00Z' },
      ],
    },
  })
  expect(poll.status()).toBe(201)
  const pollId = ((await poll.json()).data as { id: string }).id
  return { id, pollId }
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`accesibilidad (${scheme})`, () => {
    test.use({ colorScheme: scheme })

    test('páginas públicas', async ({ page }) => {
      for (const url of ['/', '/login', '/register']) {
        await open(page, url)
        await expectNoSeriousViolations(page, url)
      }
    })

    test('páginas del calendario y modales', async ({ page }) => {
      test.setTimeout(120_000)
      await open(page, '/')
      const { id, pollId } = await setupCalendar(page)

      await open(page, '/calendars')
      await expect(page.getByTestId('calendar-card')).toHaveCount(1)
      await expectNoSeriousViolations(page, '/calendars')

      for (const view of ['month', 'week', 'day', 'agenda']) {
        await open(page, `/calendars/${id}?view=${view}&date=2030-06-15`)
        await expect(page.getByTestId('calendar-toolbar')).toBeVisible()
        await expectNoSeriousViolations(page, `calendar ${view}`)
      }

      await page.getByTestId('agenda-event').first().click()
      await expect(page.getByTestId('event-detail')).toBeVisible()
      await settleDialog(page)
      await expectNoSeriousViolations(page, 'event detail')
      await page.keyboard.press('Escape')
      await page.getByTestId('new-event').click()
      await expect(page.getByTestId('event-form')).toBeVisible()
      await settleDialog(page)
      await expectNoSeriousViolations(page, 'event form')
      await page.keyboard.press('Escape')

      const sections: [string, string][] = [
        ['shifts?date=2030-06-15', 'shift-toolbar'],
        ['overlap', 'overlap-form'],
        ['availability', 'availability-form'],
        ['polls', 'poll-item'],
        [`polls/${pollId}`, 'poll-option'],
        ['activity', 'activity-item'],
        ['settings', 'member-row'],
      ]
      for (const [path, testid] of sections) {
        await open(page, `/calendars/${id}/${path}`)
        await expect(page.getByTestId(testid).first()).toBeVisible()
        await expectNoSeriousViolations(page, path)
      }

      await open(page, '/account')
      await expect(page.getByTestId('appearance-card')).toBeVisible()
      await expectNoSeriousViolations(page, '/account')

      // Con un acento y un tono distintos, el contraste sigue siendo AA.
      const themes = [
        { accent: 'amber', surface: 'cool' },
        { accent: 'rose', surface: 'cool' },
        { accent: 'pink', surface: 'rose' },
        { accent: 'teal', surface: 'custom', surfaceColor: '#7c3aed' },
      ]
      for (const theme of themes) {
        const res = await page.request.patch('/api/me', {
          data: { preferences: { ...theme, eventColorMode: 'category' } },
        })
        expect(res.status()).toBe(200)
        await open(page, `/calendars/${id}?view=month&date=2030-06-15`)
        await expect(page.locator('html')).toHaveAttribute('data-surface', theme.surface)
        await expectNoSeriousViolations(page, `calendar month (${theme.accent}/${theme.surface})`)
        await open(page, '/account')
        await expectNoSeriousViolations(page, `/account (${theme.accent}/${theme.surface})`)
      }
    })
  })
}

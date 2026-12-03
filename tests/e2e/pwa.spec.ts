import { expect, test } from '@playwright/test'
import { open, registerAndLand } from './helpers'

test.describe('PWA', () => {
  test('publica un manifiesto instalable con iconos', async ({ page, request }) => {
    await open(page, '/login')
    const href = await page.locator('link[rel="manifest"]').getAttribute('href')
    expect(href).toBeTruthy()
    const res = await request.get(href!)
    expect(res.ok()).toBe(true)
    const manifest = await res.json()
    expect(manifest.display).toBe('standalone')
    expect(manifest.start_url).toBe('/calendars')
    const sizes = manifest.icons.map((i: { sizes: string }) => i.sizes)
    expect(sizes).toEqual(expect.arrayContaining(['192x192', '512x512']))
    for (const icon of manifest.icons) {
      expect((await request.get(`/${icon.src}`)).ok()).toBe(true)
    }
  })

  test('registra el service worker', async ({ page }) => {
    await open(page, '/login')
    await page.evaluate(() => navigator.serviceWorker.ready)
    const scope = await page.evaluate(
      async () => (await navigator.serviceWorker.getRegistration())?.scope,
    )
    expect(scope).toMatch(/\/$/)
  })

  test('avisa cuando se pierde la conexión', async ({ page, context }) => {
    await registerAndLand(page)
    await expect(page.getByTestId('offline-banner')).toHaveCount(0)
    await context.setOffline(true)
    await expect(page.getByTestId('offline-banner')).toBeVisible()
    await context.setOffline(false)
    await expect(page.getByTestId('offline-banner')).toHaveCount(0)
  })
})

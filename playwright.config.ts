import { defineConfig, devices } from '@playwright/test'

const PORT = 3100

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  workers: process.env.CI ? 2 : 6,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  expect: { timeout: 10_000 },
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: 'es-ES',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: 'npm run build && node .output/server/index.mjs',
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 300_000,
    env: {
      PORT: String(PORT),
      NITRO_PORT: String(PORT),
      PGLITE_DIR: '.data/pglite-e2e',
      NUXT_APP_SECRET: 'e2e-session-password-with-at-least-32-chars',
      NUXT_AUTH_RATE_LIMIT: '100000',
      // Un administrador por proyecto (tests/e2e/admin.spec.ts)
      NUXT_ADMIN_EMAILS: 'admin-desktop@example.com,admin-mobile@example.com',
    },
  },
})

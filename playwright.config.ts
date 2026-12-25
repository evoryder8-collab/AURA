import { defineConfig, devices } from '@playwright/test'

// Checkouts of this repository can run their suites side by side, each on its own port.
const origin = `http://127.0.0.1:${process.env.E2E_PORT ?? 4173}`

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  retries: process.env.CI ? 2 : 0,
  timeout: process.env.CI ? 90_000 : 30_000,
  // Lazily loaded screens (Session Mode, the PDF) can take a few seconds on a busy runner.
  expect: { timeout: 10_000 },
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? [['html', { open: 'never' }], ['github']] : 'list',
  use: {
    baseURL: origin,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    // CI tests the production bundle it just built; locally the dev server keeps feedback fast.
    command: process.env.CI
      ? `npx vite preview --host 127.0.0.1 --port ${new URL(origin).port} --strictPort`
      : `npm run dev -- --host 127.0.0.1 --port ${new URL(origin).port} --strictPort`,
    url: `${origin}/AURA/`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      VITE_APP_ENV: 'test',
      VITE_DEMO_MODE: 'true',
      VITE_BASE_PATH: '/AURA/',
    },
  },
})

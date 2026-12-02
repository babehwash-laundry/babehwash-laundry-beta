import { defineConfig, devices } from '@playwright/test'

const env =
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {}
const isCI = Boolean(env.CI)
const baseURL = env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3760'

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  workers: isCI ? 1 : undefined,
  reporter: isCI ? 'github' : 'list',
  use: {
    baseURL,
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: 'bun run dev:web',
    url: `${baseURL}/login`,
    reuseExistingServer: !isCI,
    timeout: 120_000,
  },
})

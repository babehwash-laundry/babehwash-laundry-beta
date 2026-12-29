import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig, devices } from '@playwright/test'

const envFilePath = resolve('.env.e2e.local')
if (existsSync(envFilePath) && typeof process.loadEnvFile === 'function') {
  try {
    process.loadEnvFile(envFilePath)
  } catch {
    // Ignore optional local E2E env file errors (e.g. CI uses workflow secrets).
  }
}

const env =
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {}
const isCI = Boolean(env.CI)
const baseURL = env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3760'
const isExternalBaseUrl = Boolean(
  env.PLAYWRIGHT_BASE_URL && !/\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(env.PLAYWRIGHT_BASE_URL),
)

export const OWNER_STORAGE_STATE = 'playwright/.auth/owner.json'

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
      name: 'setup',
      testMatch: /auth\.setup\.ts/,
    },
    {
      name: 'public-chromium',
      testMatch: /auth-smoke\.spec\.ts/,
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'authenticated-chromium',
      testMatch: /laundry-ops-flow\.spec\.ts/,
      dependencies: ['setup'],
      use: {
        ...devices['Desktop Chrome'],
        storageState: OWNER_STORAGE_STATE,
      },
    },
  ],
  ...(isExternalBaseUrl
    ? {}
    : {
        webServer: {
          command: 'bun run dev:web',
          url: `${baseURL}/login`,
          reuseExistingServer: !isCI,
          timeout: 120_000,
        },
      }),
})

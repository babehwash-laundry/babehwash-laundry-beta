import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { expect, test as setup } from '@playwright/test'
import { OWNER_STORAGE_STATE } from '../playwright.config'

const env =
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {}

const e2eEmail = (env.E2E_EMAIL ?? env.E2E_AUTH_EMAIL)?.trim()
const e2ePassword = (env.E2E_PASSWORD ?? env.E2E_AUTH_PASSWORD)?.trim()

setup('authenticate owner and save storageState', async ({ page }) => {
  mkdirSync(dirname(OWNER_STORAGE_STATE), { recursive: true })

  if (!e2eEmail || !e2ePassword) {
    // Keep a valid empty state file when credentials are omitted in offline local runs.
    writeFileSync(OWNER_STORAGE_STATE, JSON.stringify({ cookies: [], origins: [] }))
    setup.skip(true, 'Set E2E_EMAIL and E2E_PASSWORD to generate authenticated storageState.')
    return
  }

  await page.goto('/login')
  await expect(page.getByRole('heading', { name: 'Masuk' })).toBeVisible()
  await page.getByLabel(/^Email/).fill(e2eEmail)
  await page.getByLabel(/^Kata sandi/).fill(e2ePassword)

  await Promise.all([
    page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 30_000 }),
    page.getByRole('button', { name: 'Masuk' }).click(),
  ])

  await page.context().storageState({ path: OWNER_STORAGE_STATE })
})

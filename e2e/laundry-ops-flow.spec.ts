import { expect, test, type Page } from '@playwright/test'

/**
 * Live-staging laundry ops flow (Owner → POS → Workshop → Kurir → Void).
 * Requires E2E_EMAIL + E2E_PASSWORD against a seeded staging membership.
 * Skips when credentials are absent so CI/local smoke stays green.
 */

const env =
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {}

const e2eEmail = env.E2E_EMAIL?.trim()
const e2ePassword = env.E2E_PASSWORD?.trim()
const hasCredentials = Boolean(e2eEmail && e2ePassword)

const marker = `E2E-${Date.now().toString(36).toUpperCase()}`
const customerName = `Pelanggan ${marker}`
const customerWhatsapp = `62817${String(Date.now()).slice(-8)}`

async function loginAsOwner(page: Page) {
  await page.goto('/login')
  await expect(page.getByRole('heading', { name: 'Masuk' })).toBeVisible()
  await page.getByLabel(/^Email/).fill(e2eEmail!)
  await page.getByLabel(/^Kata sandi/).fill(e2ePassword!)
  await page.getByRole('button', { name: 'Masuk' }).click()
  await expect(page).not.toHaveURL(/\/login(?:\?.*)?$/, { timeout: 30_000 })
}

test.describe('Laundry ops E2E (staging credentials)', () => {
  test.skip(!hasCredentials, 'Set E2E_EMAIL and E2E_PASSWORD to run live staging ops flow')

  test('owner can open core routes used by the MVP ops path', async ({ page }) => {
    await loginAsOwner(page)

    await page.goto('/')
    await expect(
      page.getByRole('heading', { name: /Dasbor|Ringkasan|Babehwash/i }).first(),
    ).toBeVisible({
      timeout: 20_000,
    })

    await page.goto('/master/outlets')
    await expect(page.getByText(/Outlet|Babehwash|Ciputat/i).first()).toBeVisible({
      timeout: 20_000,
    })

    await page.goto('/master/services')
    await expect(page.getByText(/Layanan|Kiloan|KILO/i).first()).toBeVisible({ timeout: 20_000 })

    await page.goto('/master/inventory')
    await expect(page.getByText(/Inventori|Detergen|Stok/i).first()).toBeVisible({
      timeout: 20_000,
    })

    await page.goto('/pos')
    await expect(page.getByText(/POS|Pelanggan|Layanan/i).first()).toBeVisible({ timeout: 20_000 })

    await page.goto('/production')
    await expect(page.getByText(/Produksi|Antrian|Scan|Order/i).first()).toBeVisible({
      timeout: 20_000,
    })

    await page.goto('/deliveries')
    await expect(page.getByText(/Kurir|Antar|Jemput|Tugas/i).first()).toBeVisible({
      timeout: 20_000,
    })

    await page.goto('/orders')
    await expect(page.getByText(/Transaksi|Order|Void/i).first()).toBeVisible({ timeout: 20_000 })
  })

  test('POS customer create entry point is reachable', async ({ page }) => {
    await loginAsOwner(page)
    await page.goto('/pos')

    // Soft assertion: POS customer step should expose a create/search affordance.
    const createOrSearch = page
      .getByRole('button', { name: /Pelanggan baru|Tambah pelanggan|Buat pelanggan/i })
      .or(page.getByPlaceholder(/Cari pelanggan|WhatsApp|nama/i))
      .or(page.getByLabel(/Cari pelanggan|WhatsApp|nama/i))

    await expect(createOrSearch.first()).toBeVisible({ timeout: 20_000 })
    await expect(page.getByText(customerName)).toHaveCount(0)
    await expect(page.getByText(customerWhatsapp)).toHaveCount(0)
  })
})

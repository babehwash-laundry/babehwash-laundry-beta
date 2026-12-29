import { expect, test } from '@playwright/test'

/**
 * Live-staging laundry ops flow (reuses owner `storageState` from `e2e/auth.setup.ts`).
 * Requires E2E_EMAIL + E2E_PASSWORD against a seeded staging membership.
 * Skips when credentials are absent so offline local smoke stays green.
 */

const env =
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {}

const e2eEmail = (env.E2E_EMAIL ?? env.E2E_AUTH_EMAIL)?.trim()
const e2ePassword = (env.E2E_PASSWORD ?? env.E2E_AUTH_PASSWORD)?.trim()
const hasCredentials = Boolean(e2eEmail && e2ePassword)

const marker = `E2E-${Date.now().toString(36).toUpperCase()}`
const customerName = `Pelanggan ${marker}`
const customerWhatsapp = `62817${String(Date.now()).slice(-8)}`

test.describe('Laundry ops E2E (staging credentials)', () => {
  test.skip(!hasCredentials, 'Set E2E_EMAIL and E2E_PASSWORD to run live staging ops flow')

  test('owner can open all 16 _app routes with zero console errors and zero 5xx', async ({
    page,
  }) => {
    const consoleErrors: string[] = []
    const serverErrors: string[] = []
    let currentRoute = '/'

    page.on('console', (message) => {
      if (message.type() === 'error') {
        consoleErrors.push(`[${currentRoute}] ${message.text()}`)
      }
    })
    page.on('response', (response) => {
      if (response.status() >= 500) {
        serverErrors.push(`[${currentRoute}] ${response.status()} ${response.url()}`)
      }
    })

    const routes: ReadonlyArray<{ path: string; heading: RegExp }> = [
      { path: '/', heading: /^Ringkasan$/ },
      { path: '/pos', heading: /^POS Kasir$/ },
      { path: '/orders', heading: /^Transaksi$/ },
      { path: '/customers', heading: /^Pelanggan$/ },
      { path: '/production', heading: /^Produksi$/ },
      { path: '/deliveries', heading: /^Kurir$/ },
      { path: '/master/outlets', heading: /^Outlet$/ },
      { path: '/master/services', heading: /^Layanan$/ },
      { path: '/master/perfumes', heading: /^Parfum$/ },
      { path: '/master/items', heading: /^Item$/ },
      { path: '/master/inventory', heading: /^Inventori$/ },
      { path: '/master/payment-methods', heading: /^Metode bayar$/ },
      { path: '/master/vouchers', heading: /^Voucher$/ },
      { path: '/settings/users', heading: /^Pengguna$/ },
      { path: '/settings/audit-logs', heading: /^Riwayat audit$/ },
      { path: '/profile', heading: /^Profil$/ },
    ]

    for (const route of routes) {
      currentRoute = route.path
      await page.goto(route.path)
      await expect(page.getByRole('heading', { name: route.heading }).first()).toBeVisible({
        timeout: 20_000,
      })
    }

    expect(
      consoleErrors,
      `console errors across _app routes: ${consoleErrors.join(' | ')}`,
    ).toEqual([])
    expect(serverErrors, `HTTP 5xx across _app routes: ${serverErrors.join(' | ')}`).toEqual([])
  })

  test('POS customer create entry point is reachable', async ({ page }) => {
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

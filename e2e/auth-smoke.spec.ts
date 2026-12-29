import { expect, test, type Page } from '@playwright/test'

/**
 * Auth smoke (BFF / ADR 0009).
 *
 * Automated coverage (local `bun run test:e2e`):
 * - Public nav: login / signup / forgot-password / 404 / unauth redirect
 * - No browser traffic to `*.supabase.co` on public pages
 * - HTML/JS responses do not embed `VITE_SUPABASE_*` or `sb_publishable_`
 * - `GET /api/auth/session` is unauthenticated without cookies
 * - Optional password login when `E2E_AUTH_EMAIL` + `E2E_AUTH_PASSWORD` are set
 *
 * Manual staging checklist (do not run against prod):
 * 1. DevTools → Application → Cookies: access/refresh are HttpOnly (`babehwash_*` or `__Host-babehwash_*`)
 * 2. Network: login/signup/refresh never call `*.supabase.co` from the browser; only same-origin `/api/auth/*`
 * 3. After login, `GET /api/auth/session` returns `{ authenticated: true, ... }` without tokens
 * 4. Logout clears session cookies; protected routes redirect to `/login`
 * 5. OAuth Google (if enabled): start → provider → `/api/auth/callback` sets cookies server-side
 */

const env =
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {}

const e2eAuthEmail = (env.E2E_AUTH_EMAIL ?? env.E2E_EMAIL)?.trim()
const e2eAuthPassword = (env.E2E_AUTH_PASSWORD ?? env.E2E_PASSWORD)?.trim()
const hasE2eCredentials = Boolean(e2eAuthEmail && e2eAuthPassword)

async function assertNoClientSupabaseExposure(page: Page) {
  const supabaseRequests: string[] = []
  page.on('request', (request) => {
    const url = request.url()
    if (/supabase\.co/i.test(url) || /\/auth\/v1\//i.test(url)) {
      supabaseRequests.push(url)
    }
  })

  await page.goto('/login')
  await expect(page.getByRole('heading', { name: 'Masuk' })).toBeVisible()

  const html = await page.content()
  expect(html).not.toMatch(/VITE_SUPABASE_/i)
  expect(html).not.toMatch(/sb_publishable_/i)

  const scriptUrls = await page
    .locator('script[src]')
    .evaluateAll((nodes) =>
      nodes
        .map((node) => (node as HTMLScriptElement).src)
        .filter((src) => Boolean(src) && !src.includes('chrome-extension')),
    )

  for (const src of scriptUrls.slice(0, 12)) {
    const response = await page.request.get(src)
    if (!response.ok()) continue
    const body = await response.text()
    expect(body, `client bundle must not embed VITE_SUPABASE_ (${src})`).not.toMatch(
      /VITE_SUPABASE_/i,
    )
    expect(body, `client bundle must not embed publishable key (${src})`).not.toMatch(
      /sb_publishable_/i,
    )
  }

  expect(
    supabaseRequests,
    `browser must not call Supabase Auth directly: ${supabaseRequests.join(', ')}`,
  ).toEqual([])
}

test.describe('Auth & routing smoke', () => {
  test('redirects unauthenticated root access to /login', async ({ page }) => {
    await page.goto('/')

    await expect(page).toHaveURL(/\/login(?:\?.*)?$/)
    await expect(page.getByRole('heading', { name: 'Masuk' })).toBeVisible()
  })

  test('renders login form and navigates to signup and forgot-password', async ({ page }) => {
    await page.goto('/login')

    await expect(page.getByRole('heading', { name: 'Masuk' })).toBeVisible()
    await expect(page.getByLabel(/^Email/)).toBeVisible()
    await expect(page.getByLabel(/^Kata sandi/)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Masuk' })).toBeVisible()

    await page.getByRole('link', { name: 'Lupa kata sandi?' }).click()
    await expect(page).toHaveURL(/\/forgot-password$/)
    await expect(page.getByRole('heading', { name: 'Lupa kata sandi' })).toBeVisible()
    await expect(page.getByLabel(/^Email/)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Kirim tautan' })).toBeVisible()

    await page.getByRole('link', { name: 'Kembali ke halaman masuk' }).click()
    await expect(page).toHaveURL(/\/login$/)

    await page.getByRole('link', { name: 'Daftar' }).click()
    await expect(page).toHaveURL(/\/signup$/)
    await expect(page.getByRole('heading', { name: 'Daftar' })).toBeVisible()
    await expect(page.getByLabel(/^Email/)).toBeVisible()
    await expect(page.getByLabel(/^Kata sandi/)).toBeVisible()
    await expect(page.getByLabel(/^Konfirmasi kata sandi/)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Daftar' })).toBeVisible()
  })

  test('renders 404 page for unknown routes', async ({ page }) => {
    await page.goto('/rute-tidak-ditemukan-e2e')

    await expect(page.getByRole('heading', { name: 'Halaman tidak ditemukan' })).toBeVisible()
    await expect(page.getByText('Halaman yang Anda buka tidak tersedia.')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Kembali ke ringkasan' })).toBeVisible()
  })

  test('renders clean not-found state for invalid public receipt token', async ({ page }) => {
    const serverErrors: string[] = []
    page.on('response', (response) => {
      if (response.status() >= 500) {
        serverErrors.push(`${response.status()} ${response.url()}`)
      }
    })

    await page.goto('/nota/token-tidak-valid')

    await expect(page.getByRole('heading', { name: 'Nota tidak ditemukan' })).toBeVisible({
      timeout: 20_000,
    })
    await expect(page.getByText('Endpoint tidak ditemukan')).toHaveCount(0)
    expect(serverErrors, `unexpected 5xx responses: ${serverErrors.join(', ')}`).toEqual([])
  })

  test('does not expose Supabase keys or call Supabase from the browser on public pages', async ({
    page,
  }) => {
    await assertNoClientSupabaseExposure(page)
  })

  test('auth session endpoint reports unauthenticated without cookies', async ({ request }) => {
    const response = await request.get('/api/auth/session')
    expect(response.ok()).toBeTruthy()

    const cacheControl = response.headers()['cache-control'] ?? ''
    expect(cacheControl.toLowerCase()).toMatch(/no-store/)

    const body = (await response.json()) as {
      authenticated?: boolean
      access_token?: unknown
      refresh_token?: unknown
      accessToken?: unknown
      refreshToken?: unknown
    }

    expect(body.authenticated).toBe(false)
    expect(body.access_token ?? body.accessToken).toBeUndefined()
    expect(body.refresh_token ?? body.refreshToken).toBeUndefined()
  })

  test('password login rejects wrong password, sets HttpOnly cookies on success, and clears session on logout', async ({
    page,
  }) => {
    test.skip(
      !hasE2eCredentials,
      'Set E2E_AUTH_EMAIL and E2E_AUTH_PASSWORD to exercise BFF login against a real Auth backend.',
    )

    await page.goto('/login')
    await page.getByLabel(/^Email/).fill(e2eAuthEmail!)
    await page.getByLabel(/^Kata sandi/).fill('KataSandiSalah!999')
    await page.getByRole('button', { name: 'Masuk' }).click()

    await expect(page).toHaveURL(/\/login(?:\?.*)?$/)
    await expect(
      page
        .getByRole('alert')
        .or(page.getByText(/salah|tidak valid|gagal/i))
        .first(),
    ).toBeVisible({
      timeout: 15_000,
    })

    await page.getByLabel(/^Kata sandi/).fill(e2eAuthPassword!)

    await Promise.all([
      page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 30_000 }),
      page.getByRole('button', { name: 'Masuk' }).click(),
    ])

    const cookies = await page.context().cookies()
    const access = cookies.find(
      (cookie) => cookie.name === 'babehwash_access' || cookie.name === '__Host-babehwash_access',
    )
    const refresh = cookies.find(
      (cookie) => cookie.name === 'babehwash_refresh' || cookie.name === '__Host-babehwash_refresh',
    )

    expect(access, 'expected access session cookie after BFF login').toBeTruthy()
    expect(refresh, 'expected refresh session cookie after BFF login').toBeTruthy()
    expect(access?.httpOnly).toBe(true)
    expect(refresh?.httpOnly).toBe(true)

    const sessionResponse = await page.request.get('/api/auth/session')
    expect(sessionResponse.ok()).toBeTruthy()
    const session = (await sessionResponse.json()) as {
      authenticated?: boolean
      access_token?: unknown
      refresh_token?: unknown
    }
    expect(session.authenticated).toBe(true)
    expect(session.access_token).toBeUndefined()
    expect(session.refresh_token).toBeUndefined()

    const origin = new URL(page.url()).origin
    const logoutResponse = await page.request.post('/api/auth/logout', {
      headers: { Origin: origin },
    })
    expect(logoutResponse.ok()).toBeTruthy()

    const afterLogoutSession = await page.request.get('/api/auth/session')
    expect(afterLogoutSession.ok()).toBeTruthy()
    const afterLogoutBody = (await afterLogoutSession.json()) as { authenticated?: boolean }
    expect(afterLogoutBody.authenticated).toBe(false)

    await page.goto('/pos')
    await expect(page).toHaveURL(/\/login(?:\?.*)?$/)
  })
})

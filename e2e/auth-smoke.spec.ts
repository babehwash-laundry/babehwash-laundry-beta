import { expect, test } from '@playwright/test'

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
    await expect(page.getByRole('link', { name: 'Kembali ke dasbor' })).toBeVisible()
  })
})

import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: [
      {
        find: '@',
        replacement: fileURLToPath(new URL('./apps/web/src', import.meta.url)),
      },
      {
        find: /^@babehwash-laundry-beta\/shared\/(.+)$/,
        replacement: `${fileURLToPath(new URL('./packages/shared/src', import.meta.url))}/$1.ts`,
      },
    ],
  },
  test: {
    include: ['packages/**/*.test.{ts,tsx}', 'apps/**/*.test.{ts,tsx}', 'e2e/**/*.test.ts'],
    passWithNoTests: false,
  },
})

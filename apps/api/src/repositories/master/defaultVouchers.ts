import type { vouchers } from '../../db/schema'

export const DEFAULT_DISCOUNT_PERCENTS = [10, 20, 30, 40, 50] as const

const UPPERCASE_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
const REJECTION_LIMIT = Math.floor(256 / UPPERCASE_ALPHABET.length) * UPPERCASE_ALPHABET.length

export type DefaultDiscountVoucherInsert = Omit<
  typeof vouchers.$inferInsert,
  'id' | 'createdAt' | 'updatedAt' | 'deletedAt'
>

/**
 * Generates a 3-character uppercase A-Z prefix using Web Crypto with rejection sampling
 * (zero modulo bias, Cloudflare Workers-safe).
 */
export function generateDiscountSlugPrefix(): string {
  let prefix = ''
  const buf = new Uint8Array(8)
  while (prefix.length < 3) {
    crypto.getRandomValues(buf)
    for (let i = 0; i < buf.length && prefix.length < 3; i += 1) {
      const value = buf[i]!
      if (value < REJECTION_LIMIT) {
        prefix += UPPERCASE_ALPHABET[value % UPPERCASE_ALPHABET.length]!
      }
    }
  }
  return prefix
}

/** Builds the 5 default percent discount vouchers (10%–50%) for a new organization. */
export function buildDefaultDiscountVouchers({
  organizationId,
  createdBy,
  prefix,
}: {
  organizationId: string
  createdBy: string | null
  prefix?: string | undefined
}): DefaultDiscountVoucherInsert[] {
  const resolvedPrefix = (prefix ?? generateDiscountSlugPrefix()).trim().toUpperCase()
  return DEFAULT_DISCOUNT_PERCENTS.map((percent) => ({
    organizationId,
    code: `${resolvedPrefix}DISC${percent}`,
    name: `Diskon ${percent}%`,
    voucherType: 'percent' as const,
    value: percent,
    minOrderAmount: null,
    maxDiscountAmount: null,
    validFrom: null,
    validTo: null,
    isActive: true,
    createdBy,
    updatedBy: createdBy,
  }))
}

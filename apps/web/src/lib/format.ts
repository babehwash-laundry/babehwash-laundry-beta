import { getAppTimezone } from '@babehwash-laundry-beta/shared/locale'

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
] as const

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/
const INT_STRING_RE = /^-?\d+$/

function parseIntegerMinor(amount: number | bigint | string): bigint {
  if (typeof amount === 'bigint') return amount

  if (typeof amount === 'number') {
    if (!Number.isFinite(amount)) return 0n
    const rounded = Math.round(amount)
    return Object.is(rounded, -0) ? 0n : BigInt(rounded)
  }

  const trimmed = amount.trim()
  if (!trimmed) return 0n

  if (INT_STRING_RE.test(trimmed)) {
    return BigInt(trimmed)
  }

  const parsed = Number(trimmed)
  if (!Number.isFinite(parsed)) return 0n
  const rounded = Math.round(parsed)
  return Object.is(rounded, -0) ? 0n : BigInt(rounded)
}

function groupThousands(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

/** Format IDR integer amount: Rp 1.250.000, -Rp 250.000, Rp 0. */
export function formatCurrency(amount: number | bigint | string): string {
  const value = parseIntegerMinor(amount)
  if (value === 0n) return 'Rp 0'
  const absDigits = (value < 0n ? -value : value).toString()
  const formatted = groupThousands(absDigits)
  return value < 0n ? `-Rp ${formatted}` : `Rp ${formatted}`
}

/** Clean currency input string to minor digit string without thousand separators or leading zeros. */
export function parseCurrencyInput(raw: string): string {
  const digits = raw.replace(/\D/g, '')
  if (!digits) return ''
  return digits.replace(/^0+(?=\d)/, '')
}

/** Format currency input value with dotted thousands without Rp prefix. */
export function formatCurrencyInput(value: string | number | bigint): string {
  const digits =
    typeof value === 'bigint'
      ? (value < 0n ? -value : value).toString()
      : typeof value === 'number'
        ? Number.isFinite(value)
          ? Math.trunc(Math.abs(value)).toString()
          : ''
        : parseCurrencyInput(value)

  if (!digits) return ''
  return groupThousands(digits)
}

/** Format date to short Indonesian display (e.g. 2026-11-17 -> 17 Nov 2026). */
export function formatShortDate(dateStr: string): string {
  const trimmed = dateStr.trim()
  const match = ISO_DATE_RE.exec(trimmed)
  if (match) {
    const year = Number(match[1])
    const monthIndex = Number(match[2]) - 1
    const day = Number(match[3])
    const month = SHORT_MONTHS[monthIndex]
    if (month && day >= 1 && day <= 31) {
      return `${day} ${month} ${year}`
    }
  }

  const parsed = new Date(trimmed)
  if (Number.isNaN(parsed.getTime())) return dateStr

  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: getAppTimezone(),
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(parsed)

  const year = parts.find((part) => part.type === 'year')?.value
  const monthNum = Number(parts.find((part) => part.type === 'month')?.value)
  const day = Number(parts.find((part) => part.type === 'day')?.value)
  const month = SHORT_MONTHS[monthNum - 1]
  if (!year || !month || Number.isNaN(day)) return dateStr
  return `${day} ${month} ${year}`
}

/** Format date range with hyphen separator (e.g. 1 Nov 2026 - 17 Nov 2026). */
export function formatDateRange(from: string, to: string): string {
  return `${formatShortDate(from)} - ${formatShortDate(to)}`
}

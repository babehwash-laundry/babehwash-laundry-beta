import { describe, expect, it } from 'vitest'
import {
  formatCurrency,
  formatCurrencyInput,
  formatDateRange,
  formatShortDate,
  parseCurrencyInput,
} from './format'

describe('formatCurrency', () => {
  it('formats zero and positive numbers with dot thousand separators', () => {
    expect(formatCurrency(0)).toBe('Rp 0')
    expect(formatCurrency('0')).toBe('Rp 0')
    expect(formatCurrency(0n)).toBe('Rp 0')
    expect(formatCurrency(1250000)).toBe('Rp 1.250.000')
    expect(formatCurrency('1250000')).toBe('Rp 1.250.000')
    expect(formatCurrency(9007199254740993n)).toBe('Rp 9.007.199.254.740.993')
  })

  it('formats negative numbers with minus sign before Rp', () => {
    expect(formatCurrency(-250000)).toBe('-Rp 250.000')
    expect(formatCurrency('-1250000')).toBe('-Rp 1.250.000')
    expect(formatCurrency(-5000n)).toBe('-Rp 5.000')
    expect(formatCurrency(-0)).toBe('Rp 0')
  })
})

describe('formatCurrencyInput and parseCurrencyInput', () => {
  it('formats dotted thousands without Rp prefix', () => {
    expect(formatCurrencyInput('')).toBe('')
    expect(formatCurrencyInput('1250000')).toBe('1.250.000')
    expect(formatCurrencyInput('Rp 1.250.000')).toBe('1.250.000')
    expect(formatCurrencyInput(250000)).toBe('250.000')
    expect(formatCurrencyInput(1000000n)).toBe('1.000.000')
  })

  it('cleans non-digit characters and excess leading zeros', () => {
    expect(parseCurrencyInput('Rp 1.250.000')).toBe('1250000')
    expect(parseCurrencyInput('000250.000')).toBe('250000')
    expect(parseCurrencyInput('000')).toBe('0')
    expect(parseCurrencyInput('abc')).toBe('')
  })
})

describe('formatShortDate and formatDateRange', () => {
  it('formats ISO dates to short Indonesian month format', () => {
    expect(formatShortDate('2026-11-17')).toBe('17 Nov 2026')
    expect(formatShortDate('2026-05-01')).toBe('1 Mei 2026')
    expect(formatShortDate('2026-08-17')).toBe('17 Agu 2026')
    expect(formatShortDate('2026-10-05')).toBe('5 Okt 2026')
    expect(formatShortDate('2026-12-31')).toBe('31 Des 2026')
  })

  it('formats date ranges with hyphen separator', () => {
    expect(formatDateRange('2026-11-01', '2026-11-17')).toBe('1 Nov 2026 - 17 Nov 2026')
  })
})

import { describe, expect, it } from 'vitest'
import {
  DEFAULT_LOCALE,
  DEFAULT_TIMEZONE,
  getAppLocale,
  getAppTimezone,
  resolveLocale,
  resolveTimezone,
} from './locale'

describe('locale config', () => {
  it('has backward compatible defaults', () => {
    expect(DEFAULT_LOCALE).toBe('id-ID')
    expect(DEFAULT_TIMEZONE).toBe('Asia/Jakarta')
  })

  it('resolves valid values and falls back on invalid ones', () => {
    expect(resolveLocale('en-US')).toBe('en-US')
    expect(resolveLocale('not a locale!!')).toBe(DEFAULT_LOCALE)
    expect(resolveLocale(undefined)).toBe(DEFAULT_LOCALE)
    expect(resolveLocale('  ')).toBe(DEFAULT_LOCALE)
    expect(resolveTimezone('America/New_York')).toBe('America/New_York')
    expect(resolveTimezone('Mars/Olympus')).toBe(DEFAULT_TIMEZONE)
    expect(resolveTimezone(null)).toBe(DEFAULT_TIMEZONE)
  })

  it('env getters return defaults when unset', () => {
    expect(getAppLocale()).toBe(DEFAULT_LOCALE)
    expect(getAppTimezone()).toBe(DEFAULT_TIMEZONE)
  })
})

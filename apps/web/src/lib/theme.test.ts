import { describe, expect, it } from 'vitest'
import { THEME_STORAGE_KEY, readStoredTheme } from './theme'

describe('theme storage helper', () => {
  it('returns light or dark when stored under THEME_STORAGE_KEY', () => {
    expect(THEME_STORAGE_KEY).toBe('babehwash-laundry-beta:theme')
    expect(readStoredTheme({ getItem: (k) => (k === THEME_STORAGE_KEY ? 'dark' : null) })).toBe(
      'dark',
    )
    expect(readStoredTheme({ getItem: (k) => (k === THEME_STORAGE_KEY ? 'light' : null) })).toBe(
      'light',
    )
  })

  it('returns null for missing, unknown, or throwing storage', () => {
    expect(readStoredTheme(null)).toBeNull()
    expect(readStoredTheme({ getItem: () => 'system' })).toBeNull()
    expect(
      readStoredTheme({
        getItem: () => {
          throw new Error('blocked')
        },
      }),
    ).toBeNull()
  })
})

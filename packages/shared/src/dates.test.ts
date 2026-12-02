import { afterEach, describe, expect, it, vi } from 'vitest'
import { jakartaTodayIsoDate, todayIsoDate } from './dates'

describe('jakartaTodayIsoDate', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('uses the Asia/Jakarta calendar date when UTC is still the previous day', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-06-15T20:00:00.000Z'))

    expect(jakartaTodayIsoDate()).toBe('2026-06-16')
  })

  it('stays on the same calendar date before Jakarta midnight', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-06-15T16:59:00.000Z'))

    expect(jakartaTodayIsoDate()).toBe('2026-06-15')
  })

  it('supports an explicit timezone', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-06-15T20:00:00.000Z'))

    expect(todayIsoDate('UTC')).toBe('2026-06-15')
    expect(todayIsoDate('Asia/Tokyo')).toBe('2026-06-16')
  })
})

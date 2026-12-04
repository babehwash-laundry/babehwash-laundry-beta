import { describe, expect, it } from 'vitest'
import {
  clearStoredSession,
  isSessionExpired,
  isSessionNearExpiry,
  readStoredSession,
  safeInternalPath,
  sessionGate,
  sessionStorageKey,
  takeStoredSession,
  writeStoredSession,
  type ClientSession,
} from './session'

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial))
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value)
    },
    removeItem: (key: string) => {
      data.delete(key)
    },
  }
}

const session: ClientSession = {
  email: 'sari@example.com',
  expiresAt: 1_800_000_000,
  organizationId: null,
}

describe('client session', () => {
  it('considers session expired when expiresAt has passed or is missing', () => {
    expect(isSessionExpired({ expiresAt: null }, 1)).toBe(true)
    expect(isSessionExpired(session, session.expiresAt! * 1000 - 1)).toBe(false)
    expect(isSessionExpired(session, session.expiresAt! * 1000)).toBe(true)
  })

  it('detects near-expiry within skew window', () => {
    expect(isSessionNearExpiry(session, session.expiresAt! * 1000 - 30_000, 60_000)).toBe(true)
    expect(isSessionNearExpiry(session, session.expiresAt! * 1000 - 120_000, 60_000)).toBe(false)
  })

  it('clears a previously stored app session', () => {
    const storage = memoryStorage({
      [sessionStorageKey]: JSON.stringify(session),
    })

    clearStoredSession(storage)
    expect(storage.getItem(sessionStorageKey)).toBeNull()
  })

  it('reads stored session and ignores malformed JSON', () => {
    const storage = memoryStorage()
    writeStoredSession(storage, session)
    expect(readStoredSession(storage)).toEqual(session)

    storage.setItem(sessionStorageKey, '{')
    expect(readStoredSession(storage)).toBeNull()
    storage.setItem(sessionStorageKey, JSON.stringify({ email: '' }))
    expect(readStoredSession(storage)).toBeNull()
  })

  it('removes expired sessions from storage', () => {
    const storage = memoryStorage()
    writeStoredSession(storage, session)

    expect(takeStoredSession(session.expiresAt! * 1000, storage)).toEqual({
      session: null,
      expired: true,
    })
    expect(readStoredSession(storage)).toBeNull()
  })

  it('redirects to login when session is missing or expired', () => {
    expect(sessionGate({ session: null, expired: false })).toEqual({ action: 'redirect-login' })
    expect(sessionGate({ session, expired: true })).toEqual({
      action: 'redirect-login',
      alasan: 'sesi-habis',
    })
    expect(sessionGate({ session, expired: false })).toEqual({ action: 'continue', session })
  })
})

describe('safeInternalPath', () => {
  it('only permits application paths outside the login page', () => {
    expect(safeInternalPath('/transaksi')).toBe('/transaksi')
    expect(safeInternalPath('/pengaturan/akun?tab=1')).toBe('/pengaturan/akun?tab=1')
    expect(safeInternalPath(undefined)).toBeNull()
    expect(safeInternalPath('https://evil.example')).toBeNull()
    expect(safeInternalPath('//evil.example')).toBeNull()
    expect(safeInternalPath('/login')).toBeNull()
    expect(safeInternalPath('/login?alasan=sesi-habis')).toBeNull()
  })
})

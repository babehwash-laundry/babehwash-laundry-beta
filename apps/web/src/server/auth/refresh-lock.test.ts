import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AuthRestClient } from './auth-rest'
import type { AuthServerEnv } from './env'
import {
  ACCESS_NEAR_EXPIRY_SKEW_SEC,
  isAccessTokenNearExpiry,
  refreshSessionSerialized,
  resetRefreshLockForTests,
  resolveProxyAccessToken,
} from './refresh-lock'

function encodeJwtPayload(payload: Record<string, unknown>): string {
  const json = JSON.stringify(payload)
  const base64 =
    typeof btoa === 'function' ? btoa(json) : Buffer.from(json, 'utf-8').toString('base64')
  const segment = base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
  return `hdr.${segment}.sig`
}

afterEach(() => {
  resetRefreshLockForTests()
  vi.restoreAllMocks()
})

describe('isAccessTokenNearExpiry', () => {
  it('treats missing/undecodable tokens as near expiry', () => {
    expect(isAccessTokenNearExpiry(null)).toBe(true)
    expect(isAccessTokenNearExpiry('not-a-jwt')).toBe(true)
  })

  it('uses the configured skew window', () => {
    const now = 1_000_000
    const fresh = encodeJwtPayload({ exp: now + ACCESS_NEAR_EXPIRY_SKEW_SEC + 30 })
    const soon = encodeJwtPayload({ exp: now + ACCESS_NEAR_EXPIRY_SKEW_SEC - 1 })
    expect(isAccessTokenNearExpiry(fresh, now)).toBe(false)
    expect(isAccessTokenNearExpiry(soon, now)).toBe(true)
  })
})

describe('refreshSessionSerialized', () => {
  it('single-flights concurrent refreshes for the same refresh token', async () => {
    let calls = 0
    const tokens = {
      access_token: encodeJwtPayload({ exp: 2_000_000, email: 'sari@example.com' }),
      refresh_token: 'refresh-rotated',
      expires_at: 2_000_000,
      user: { email: 'sari@example.com' },
    }

    const refreshGrant = vi.fn(async () => {
      calls += 1
      await new Promise((resolve) => setTimeout(resolve, 20))
      return { ok: true as const, data: tokens }
    })

    const createClient = () =>
      ({
        refreshGrant,
      }) as unknown as AuthRestClient

    const getEnv = async (): Promise<AuthServerEnv> => ({
      supabaseUrl: 'https://auth.example',
      publishableKey: 'sb_publishable_test',
    })

    const request = new Request('http://localhost:3760/api/me', {
      headers: { cookie: 'babehwash_refresh=refresh-shared' },
    })

    const [a, b] = await Promise.all([
      refreshSessionSerialized(request, { getEnv, createClient }),
      refreshSessionSerialized(request, { getEnv, createClient }),
    ])

    expect(calls).toBe(1)
    expect(refreshGrant).toHaveBeenCalledTimes(1)
    expect(a).toEqual(b)
    expect(a.ok).toBe(true)
    if (a.ok) {
      expect(a.tokens.refresh_token).toBe('refresh-rotated')
    }
  })

  it('returns 401 when no refresh cookie is present', async () => {
    const result = await refreshSessionSerialized(new Request('http://localhost:3760/api/me'))
    expect(result).toEqual({
      ok: false,
      status: 401,
      message: 'No refresh session',
    })
  })
})

describe('resolveProxyAccessToken', () => {
  it('returns a fresh access cookie without refreshing', async () => {
    const now = Math.floor(Date.now() / 1000)
    const access = encodeJwtPayload({ exp: now + 3_600 })
    const request = new Request('http://localhost:3760/api/me', {
      headers: { cookie: `babehwash_access=${access}` },
    })

    const resolved = await resolveProxyAccessToken(request)
    expect(resolved).toEqual({
      accessToken: access,
      didRefresh: false,
      refreshFailed: null,
    })
  })
})

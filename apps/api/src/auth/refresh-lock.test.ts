import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AuthRestClient } from './auth-rest'
import { ACCESS_COOKIE_LOCAL, REFRESH_COOKIE_LOCAL } from './cookie-parse'
import { createAuthCookieContext, type AuthCookieContext } from './cookies'
import type { AuthServerEnv } from './env'
import { getAuthMessages } from './messages'
import {
  ACCESS_NEAR_EXPIRY_SKEW_SEC,
  REFRESH_REUSE_CACHE_TTL_MS,
  isAccessTokenNearExpiry,
  refreshSessionSerialized,
  resetRefreshLockForTests,
  resolveSessionAccessToken,
} from './refresh-lock'

function encodeJwtPayload(payload: Record<string, unknown>): string {
  const json = JSON.stringify(payload)
  const base64 =
    typeof btoa === 'function' ? btoa(json) : Buffer.from(json, 'utf-8').toString('base64')
  const segment = base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
  return `hdr.${segment}.sig`
}

function ctxFor(url: string, init?: RequestInit): AuthCookieContext {
  return createAuthCookieContext(new Request(url, init))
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
  it('caches plain token data within the reuse window and applies cookies per caller request', async () => {
    let clockMs = 1_000_000
    const tokens = {
      access_token: encodeJwtPayload({ exp: 2_000_000, email: 'sari@example.com' }),
      refresh_token: 'refresh-rotated',
      expires_at: 2_000_000,
      user: { email: 'sari@example.com' },
    }

    const refreshGrant = vi.fn(async () => ({ ok: true as const, data: tokens }))
    const applyCookies = vi.fn((_tokens, _ctx: AuthCookieContext) => ({
      security: { secure: false },
      expiresAt: 2_000_000,
      accessMaxAge: 86_400,
    }))

    const createClient = () =>
      ({
        refreshGrant,
      }) as unknown as AuthRestClient

    const getEnv = async (): Promise<AuthServerEnv> => ({
      supabaseUrl: 'https://auth.example',
      publishableKey: 'sb_publishable_test',
    })

    const request1 = ctxFor('http://localhost:3760/api/me', {
      headers: { cookie: `${REFRESH_COOKIE_LOCAL}=refresh-shared` },
    })
    const request2 = ctxFor('http://localhost:3760/api/members', {
      headers: { cookie: `${REFRESH_COOKIE_LOCAL}=refresh-shared` },
    })

    const first = await refreshSessionSerialized(request1, {
      getEnv,
      createClient,
      applyCookies,
      nowMs: () => clockMs,
    })

    clockMs += 1_000
    const second = await refreshSessionSerialized(request2, {
      getEnv,
      createClient,
      applyCookies,
      nowMs: () => clockMs,
    })

    expect(refreshGrant).toHaveBeenCalledTimes(1)
    expect(applyCookies).toHaveBeenCalledTimes(2)
    expect(applyCookies.mock.calls[0]?.[1]).toBe(request1)
    expect(applyCookies.mock.calls[1]?.[1]).toBe(request2)
    expect(first.ok).toBe(true)
    expect(second.ok).toBe(true)
    if (first.ok && second.ok) {
      expect(second.tokens.access_token).toBe(first.tokens.access_token)
      expect(second.tokens.refresh_token).toBe('refresh-rotated')
      expect(second.expiresAt).toBe(2_000_000)
    }

    clockMs += REFRESH_REUSE_CACHE_TTL_MS
    const request3 = ctxFor('http://localhost:3760/api/me', {
      headers: { cookie: `${REFRESH_COOKIE_LOCAL}=refresh-shared` },
    })
    await refreshSessionSerialized(request3, {
      getEnv,
      createClient,
      applyCookies,
      nowMs: () => clockMs,
    })
    expect(refreshGrant).toHaveBeenCalledTimes(2)
    expect(applyCookies).toHaveBeenCalledTimes(3)
    expect(applyCookies.mock.calls[2]?.[1]).toBe(request3)
  })

  it('does not share in-flight fetch promises across concurrent requests (workerd-safe)', async () => {
    const tokens = {
      access_token: encodeJwtPayload({ exp: 2_000_000, email: 'sari@example.com' }),
      refresh_token: 'refresh-rotated',
      expires_at: 2_000_000,
      user: { email: 'sari@example.com' },
    }

    const refreshGrant = vi.fn(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10))
      return { ok: true as const, data: tokens }
    })
    const applyCookies = vi.fn((_tokens, _ctx: AuthCookieContext) => ({
      security: { secure: false },
      expiresAt: 2_000_000,
      accessMaxAge: 86_400,
    }))

    const createClient = () =>
      ({
        refreshGrant,
      }) as unknown as AuthRestClient

    const getEnv = async (): Promise<AuthServerEnv> => ({
      supabaseUrl: 'https://auth.example',
      publishableKey: 'sb_publishable_test',
    })

    const reqA = ctxFor('http://localhost:3760/api/me', {
      headers: { cookie: `${REFRESH_COOKIE_LOCAL}=refresh-concurrent` },
    })
    const reqB = ctxFor('http://localhost:3760/api/members', {
      headers: { cookie: `${REFRESH_COOKIE_LOCAL}=refresh-concurrent` },
    })

    const [a, b] = await Promise.all([
      refreshSessionSerialized(reqA, { getEnv, createClient, applyCookies }),
      refreshSessionSerialized(reqB, { getEnv, createClient, applyCookies }),
    ])

    // Each request executes its own fetch without awaiting another request's Promise,
    // and both requests apply cookies on their own response context.
    expect(refreshGrant).toHaveBeenCalledTimes(2)
    expect(applyCookies).toHaveBeenCalledTimes(2)
    expect(new Set(applyCookies.mock.calls.map((call) => call[1]))).toEqual(new Set([reqA, reqB]))
    expect(a.ok).toBe(true)
    expect(b.ok).toBe(true)
  })

  it('returns localized 401 when no refresh cookie is present', async () => {
    const result = await refreshSessionSerialized(ctxFor('http://localhost:3760/api/me'))
    expect(result).toEqual({
      ok: false,
      status: 401,
      message: getAuthMessages('id').api.unauthorized,
    })
  })

  it('returns localized 429 when Supabase Auth rate limits refresh', async () => {
    const createClient = () =>
      ({
        refreshGrant: vi.fn(async () => ({
          ok: false as const,
          error: { status: 429, message: 'Too many requests' },
        })),
      }) as unknown as AuthRestClient

    const getEnv = async (): Promise<AuthServerEnv> => ({
      supabaseUrl: 'https://auth.example',
      publishableKey: 'sb_publishable_test',
      appLocale: 'en',
    })

    const result = await refreshSessionSerialized(
      ctxFor('http://localhost:3760/api/me', {
        headers: { cookie: `${REFRESH_COOKIE_LOCAL}=refresh-rate-limited` },
      }),
      { getEnv, createClient },
    )

    expect(result).toEqual({
      ok: false,
      status: 429,
      message: getAuthMessages('en').auth.rateLimited,
    })
  })
})

describe('resolveSessionAccessToken', () => {
  it('returns a fresh babehwash_access cookie without refreshing', async () => {
    const now = Math.floor(Date.now() / 1000)
    const access = encodeJwtPayload({ exp: now + 3_600 })
    const request = ctxFor('http://localhost:3760/api/me', {
      headers: { cookie: `${ACCESS_COOKIE_LOCAL}=${access}` },
    })

    const resolved = await resolveSessionAccessToken(request)
    expect(resolved).toEqual({
      accessToken: access,
      didRefresh: false,
      refreshFailed: null,
    })
  })

  it('refreshes near-expiry access token and applies cookies on the caller request', async () => {
    const now = Math.floor(Date.now() / 1000)
    const staleAccess = encodeJwtPayload({ exp: now + 10 })
    const rotatedAccess = encodeJwtPayload({ exp: now + 3_600 })
    const applyCookies = vi.fn((_tokens: unknown, _ctx: AuthCookieContext) => ({
      security: { secure: false },
      expiresAt: now + 3_600,
      accessMaxAge: 3_600,
    }))

    const request = ctxFor('http://localhost:3760/api/me', {
      headers: {
        cookie: `${ACCESS_COOKIE_LOCAL}=${staleAccess}; ${REFRESH_COOKIE_LOCAL}=refresh-near-expiry`,
      },
    })

    const resolved = await resolveSessionAccessToken(request, {
      getEnv: async () => ({
        supabaseUrl: 'https://auth.example',
        publishableKey: 'sb_publishable_test',
      }),
      createClient: () =>
        ({
          refreshGrant: vi.fn(async () => ({
            ok: true as const,
            data: {
              access_token: rotatedAccess,
              refresh_token: 'refresh-next',
              expires_at: now + 3_600,
            },
          })),
        }) as unknown as AuthRestClient,
      applyCookies,
    })

    expect(resolved).toEqual({
      accessToken: rotatedAccess,
      didRefresh: true,
      refreshFailed: null,
    })
    expect(applyCookies).toHaveBeenCalledTimes(1)
    expect(applyCookies.mock.calls[0]?.[1]).toBe(request)
  })
})

import { afterEach, describe, expect, it } from 'vitest'
import { isSameOriginRequest } from './csrf'
import { accessCookieMaxAgeSeconds, decodeAccessJwtClaims } from './jwt'
import { buildOAuthAuthorizeUrl } from './oauth'
import {
  createPkcePair,
  parsePkceCookiePayload,
  safeAppRedirectPath,
  serializePkceCookiePayload,
} from './pkce'
import { consumeRateLimit, resetRateLimitStateForTests } from './rate-limit'
import {
  accessCookieName,
  cookieSecurityFromRequest,
  pkceCookieName,
  refreshCookieName,
  REFRESH_COOKIE_MAX_AGE_SEC,
} from './cookie-parse'
import { resolveExpiresAt } from './session'

function encodeJwtPayload(payload: Record<string, unknown>): string {
  const json = JSON.stringify(payload)
  const base64 =
    typeof btoa === 'function' ? btoa(json) : Buffer.from(json, 'utf-8').toString('base64')
  const segment = base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
  return `hdr.${segment}.sig`
}

describe('auth jwt helpers', () => {
  it('decodes email/sub/exp from access JWT payload', () => {
    const token = encodeJwtPayload({
      sub: 'user-1',
      email: 'sari@example.com',
      exp: 1_800_000_000,
    })
    expect(decodeAccessJwtClaims(token)).toEqual({
      sub: 'user-1',
      email: 'sari@example.com',
      exp: 1_800_000_000,
    })
  })

  it('caps access cookie max-age at one day', () => {
    const now = 1_000_000
    expect(accessCookieMaxAgeSeconds(now + 500, now)).toBe(500)
    expect(accessCookieMaxAgeSeconds(now + 200_000, now)).toBe(86_400)
    expect(accessCookieMaxAgeSeconds(now - 10, now)).toBe(0)
  })
})

describe('auth csrf origin check', () => {
  it('accepts matching Origin', () => {
    const request = new Request('http://localhost:3760/api/auth/login', {
      method: 'POST',
      headers: { Origin: 'http://localhost:3760' },
    })
    expect(isSameOriginRequest(request)).toBe(true)
  })

  it('rejects cross-origin Origin', () => {
    const request = new Request('http://localhost:3760/api/auth/login', {
      method: 'POST',
      headers: { Origin: 'https://evil.example' },
    })
    expect(isSameOriginRequest(request)).toBe(false)
  })

  it('accepts same-origin Sec-Fetch-Site when Origin is absent', () => {
    const request = new Request('http://localhost:3760/api/auth/login', {
      method: 'POST',
      headers: { 'Sec-Fetch-Site': 'same-origin' },
    })
    expect(isSameOriginRequest(request)).toBe(true)
  })
})

describe('auth rate limit', () => {
  afterEach(() => {
    resetRateLimitStateForTests()
  })

  it('allows traffic under the max then blocks', () => {
    const now = 1_000
    for (let i = 0; i < 3; i += 1) {
      expect(consumeRateLimit('login:1.1.1.1', { max: 3, windowMs: 60_000, now }).allowed).toBe(
        true,
      )
    }
    const blocked = consumeRateLimit('login:1.1.1.1', { max: 3, windowMs: 60_000, now })
    expect(blocked.allowed).toBe(false)
    expect(blocked.retryAfterSec).toBeGreaterThan(0)
  })
})

describe('auth cookie naming', () => {
  it('uses __Host- names only when the request is HTTPS', () => {
    expect(cookieSecurityFromRequest(new Request('https://app.example/api/auth/login'))).toEqual({
      secure: true,
    })
    expect(cookieSecurityFromRequest(new Request('http://localhost:3760/api/auth/login'))).toEqual({
      secure: false,
    })
    expect(accessCookieName(true)).toBe('__Host-babehwash_access')
    expect(accessCookieName(false)).toBe('babehwash_access')
    expect(refreshCookieName(true)).toBe('__Host-babehwash_refresh')
    expect(pkceCookieName(false)).toBe('babehwash_pkce')
    expect(REFRESH_COOKIE_MAX_AGE_SEC).toBeGreaterThan(60 * 60 * 24 * 30)
  })
})

describe('auth pkce helpers', () => {
  it('creates s256 verifier/challenge pairs and round-trips cookie payload', async () => {
    const pair = await createPkcePair()
    expect(pair.method).toBe('s256')
    expect(pair.verifier.length).toBeGreaterThan(20)
    expect(pair.challenge.length).toBeGreaterThan(20)
    expect(pair.challenge).not.toBe(pair.verifier)

    const raw = serializePkceCookiePayload({
      state: 'abc',
      verifier: pair.verifier,
      redirect: '/reset-password',
    })
    expect(parsePkceCookiePayload(raw)).toEqual({
      state: 'abc',
      verifier: pair.verifier,
      redirect: '/reset-password',
    })
  })

  it('rejects open redirects', () => {
    expect(safeAppRedirectPath('https://evil.example')).toBe('/')
    expect(safeAppRedirectPath('//evil.example')).toBe('/')
    expect(safeAppRedirectPath('/reset-password')).toBe('/reset-password')
  })
})

describe('auth oauth authorize url', () => {
  it('builds Supabase authorize URL with PKCE params and no publishable key', () => {
    const url = buildOAuthAuthorizeUrl({
      supabaseUrl: 'https://example.supabase.co/',
      provider: 'google',
      redirectTo: 'http://localhost:3760/api/auth/callback',
      codeChallenge: 'challenge-abc',
      codeChallengeMethod: 's256',
    })
    const parsed = new URL(url)
    expect(parsed.origin + parsed.pathname).toBe('https://example.supabase.co/auth/v1/authorize')
    expect(parsed.searchParams.get('provider')).toBe('google')
    expect(parsed.searchParams.get('redirect_to')).toBe('http://localhost:3760/api/auth/callback')
    expect(parsed.searchParams.get('code_challenge')).toBe('challenge-abc')
    expect(parsed.searchParams.get('code_challenge_method')).toBe('s256')
    expect(parsed.searchParams.get('apikey')).toBeNull()
    expect(url.includes('sb_publishable')).toBe(false)
  })
})

describe('auth session expiry resolution', () => {
  it('prefers expires_at then jwt exp then expires_in', () => {
    const token = encodeJwtPayload({ exp: 2_000 })
    expect(
      resolveExpiresAt({
        access_token: token,
        refresh_token: 'r',
        expires_at: 3_000,
        expires_in: 10,
      }),
    ).toBe(3_000)
    expect(
      resolveExpiresAt({
        access_token: token,
        refresh_token: 'r',
        expires_in: 10,
      }),
    ).toBe(2_000)
  })
})

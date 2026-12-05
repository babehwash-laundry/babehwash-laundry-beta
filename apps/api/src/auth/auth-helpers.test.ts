import { afterEach, describe, expect, it, vi } from 'vitest'
import { accessCookieMaxAgeSeconds, decodeAccessJwtClaims } from './access-claims'
import {
  ACCESS_COOKIE_HOST,
  ACCESS_COOKIE_LOCAL,
  LEGACY_SESSION_COOKIE_NAME,
  ORG_COOKIE_NAME,
  PKCE_COOKIE_HOST,
  PKCE_COOKIE_LOCAL,
  REFRESH_COOKIE_HOST,
  REFRESH_COOKIE_LOCAL,
  REFRESH_COOKIE_MAX_AGE_SEC,
  accessCookieName,
  cookieSecurityFromRequest,
  pkceCookieName,
  refreshCookieName,
} from './cookie-parse'
import {
  appendSetCookies,
  clearAuthCookies,
  clearPkceCookie,
  createAuthCookieContext,
  readAccessTokenCookie,
  setAccessTokenCookie,
} from './cookies'
import { isSameOriginRequest, resolvePublicWebOrigin } from './csrf'
import {
  getAuthRuntimeFlags,
  getAuthServerEnv,
  parseBooleanEnv,
  resolveAllowedWebOrigins,
  type AuthBindings,
} from './env'
import {
  handleAuthCallback,
  handleAuthForgotPassword,
  handleAuthLogin,
  handleAuthLogout,
  handleAuthSession,
  handleGoogleOAuthStart,
} from './handlers'
import { getAuthMessages } from './messages'
import { buildOAuthAuthorizeUrl } from './oauth'
import {
  createPkcePair,
  parsePkceCookiePayload,
  safeAppRedirectPath,
  serializePkceCookiePayload,
} from './pkce'
import { consumeRateLimit, resetRateLimitStateForTests } from './rate-limit'
import { resolveExpiresAt } from './session'

const SUPABASE: AuthBindings = {
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
}

afterEach(() => {
  resetRateLimitStateForTests()
  vi.restoreAllMocks()
})

/** Decode a `Set-Cookie` value into name/value/attributes (test helper). */
function parseSetCookie(raw: string) {
  const [pair = '', ...attrs] = raw.split('; ')
  const eq = pair.indexOf('=')
  return {
    name: pair.slice(0, eq),
    value: decodeURIComponent(pair.slice(eq + 1)),
    attrs,
  }
}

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

  it('accepts the forwarded web Origin on a Service Binding URL only when allowlisted', () => {
    const allowed = ['https://app.example']
    const viaBinding = (origin: string) =>
      new Request('https://babehwash-laundry-beta-api.internal/auth/login', {
        method: 'POST',
        headers: { Origin: origin },
      })
    expect(isSameOriginRequest(viaBinding('https://app.example'), allowed)).toBe(true)
    expect(isSameOriginRequest(viaBinding('https://evil.example'), allowed)).toBe(false)
    expect(isSameOriginRequest(viaBinding('https://app.example'))).toBe(false)
  })

  it('accepts an allowlisted Referer when Origin and Sec-Fetch-Site are absent', () => {
    const request = new Request('https://babehwash-laundry-beta-api.internal/auth/login', {
      method: 'POST',
      headers: { Referer: 'https://app.example/login' },
    })
    expect(isSameOriginRequest(request, ['https://app.example'])).toBe(true)
    expect(isSameOriginRequest(request, ['https://other.example'])).toBe(false)
  })
})

describe('auth public web origin resolution', () => {
  const allowed = ['https://app.example', 'http://localhost:3760']

  it('prefers allowlisted Origin, then forwarded host, then falls back to the first origin', () => {
    const base = 'https://babehwash-laundry-beta-api.internal/auth/callback'
    expect(
      resolvePublicWebOrigin(
        new Request(base, { headers: { Origin: 'http://localhost:3760' } }),
        allowed,
      ),
    ).toBe('http://localhost:3760')
    expect(
      resolvePublicWebOrigin(
        new Request(base, {
          headers: { 'X-Forwarded-Host': 'app.example', 'X-Forwarded-Proto': 'https' },
        }),
        allowed,
      ),
    ).toBe('https://app.example')
    expect(
      resolvePublicWebOrigin(
        new Request(base, { headers: { 'X-Forwarded-Host': 'evil.example' } }),
        allowed,
      ),
    ).toBe('https://app.example')
  })

  it('splits WEB_ORIGIN and defaults to local web origins', () => {
    expect(resolveAllowedWebOrigins(' https://a.example/ , https://b.example ')).toEqual([
      'https://a.example',
      'https://b.example',
    ])
    expect(resolveAllowedWebOrigins(undefined)).toEqual([
      'http://localhost:3760',
      'http://127.0.0.1:3760',
    ])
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

describe('auth cookie naming & __Host- deletion', () => {
  it('uses babehwash_* names and __Host- only on HTTPS', () => {
    expect(cookieSecurityFromRequest(new Request('https://app.example/api/auth/login'))).toEqual({
      secure: true,
    })
    expect(cookieSecurityFromRequest(new Request('http://localhost:3760/api/auth/login'))).toEqual({
      secure: false,
    })
    expect(accessCookieName(true)).toBe('__Host-babehwash_access')
    expect(accessCookieName(false)).toBe('babehwash_access')
    expect(refreshCookieName(true)).toBe('__Host-babehwash_refresh')
    expect(refreshCookieName(false)).toBe('babehwash_refresh')
    expect(pkceCookieName(true)).toBe('__Host-babehwash_oauth')
    expect(pkceCookieName(false)).toBe('babehwash_pkce')
    expect(ORG_COOKIE_NAME).toBe('babehwash_laundry_beta_org')
    expect(LEGACY_SESSION_COOKIE_NAME).toBe('babehwash_laundry_beta_session')
    expect(REFRESH_COOKIE_MAX_AGE_SEC).toBeGreaterThan(60 * 60 * 24 * 30)
  })

  it('always sets Secure when deleting __Host-* cookies even on HTTP requests', () => {
    const ctx = createAuthCookieContext(new Request('http://localhost:3760/api/auth/logout'))
    clearAuthCookies(ctx)

    const cookies = ctx.jar.map(parseSetCookie)
    const hostDeletes = cookies.filter(({ name }) => name.startsWith('__Host-'))
    expect(hostDeletes.map(({ name }) => name)).toEqual([
      ACCESS_COOKIE_HOST,
      REFRESH_COOKIE_HOST,
      PKCE_COOKIE_HOST,
    ])
    for (const { attrs } of hostDeletes) {
      expect(attrs).toContain('Secure')
      expect(attrs).toContain('Max-Age=0')
      expect(attrs).toContain('Path=/')
      expect(attrs).toContain('HttpOnly')
    }

    const localAccess = cookies.find(({ name }) => name === ACCESS_COOKIE_LOCAL)
    expect(localAccess?.attrs).not.toContain('Secure')

    const pkceCtx = createAuthCookieContext(new Request('http://localhost:3760/api/auth/callback'))
    clearPkceCookie(pkceCtx)
    const pkce = pkceCtx.jar.map(parseSetCookie)
    expect(pkce.find(({ name }) => name === PKCE_COOKIE_HOST)?.attrs).toEqual(
      expect.arrayContaining(['Secure', 'HttpOnly', 'Path=/']),
    )
    expect(pkce.find(({ name }) => name === PKCE_COOKIE_LOCAL)?.attrs).not.toContain('Secure')

    const accessCtx = createAuthCookieContext(new Request('http://localhost:3760/api/auth/login'))
    setAccessTokenCookie(accessCtx, 'tok', 300)
    const [staleHost, fresh] = accessCtx.jar.map(parseSetCookie)
    expect(staleHost).toMatchObject({ name: ACCESS_COOKIE_HOST, value: '' })
    expect(staleHost?.attrs).toContain('Secure')
    expect(fresh).toMatchObject({ name: ACCESS_COOKIE_LOCAL, value: 'tok' })
    expect(fresh?.attrs).toEqual(
      expect.arrayContaining(['Max-Age=300', 'Path=/', 'HttpOnly', 'SameSite=Lax']),
    )
  })

  it('uses __Host- cookies when the public web origin is HTTPS even behind an internal URL', () => {
    const request = new Request('http://babehwash-laundry-beta-api.internal/auth/login')
    const ctx = createAuthCookieContext(request, 'https://app.example')
    setAccessTokenCookie(ctx, 'tok', 60)
    const fresh = parseSetCookie(ctx.jar.at(-1) ?? '')
    expect(fresh.name).toBe(ACCESS_COOKIE_HOST)
    expect(fresh.attrs).toContain('Secure')
  })

  it('appends each cookie as its own Set-Cookie header and reads cookies back', () => {
    const headers = new Headers()
    appendSetCookies(headers, ['a=1; Path=/', 'b=2; Path=/'])
    expect(headers.getSetCookie()).toEqual(['a=1; Path=/', 'b=2; Path=/'])

    const request = new Request('http://localhost:3760/api/me', {
      headers: { cookie: `${ACCESS_COOKIE_LOCAL}=tok%2E1; other=x` },
    })
    expect(readAccessTokenCookie(request)).toBe('tok.1')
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
  it('builds Supabase authorize URL with PKCE + state params and no publishable key', () => {
    const url = buildOAuthAuthorizeUrl({
      supabaseUrl: 'https://example.supabase.co/',
      provider: 'google',
      redirectTo: 'http://localhost:3760/api/auth/callback',
      codeChallenge: 'challenge-abc',
      codeChallengeMethod: 's256',
      state: 'state-xyz',
    })
    const parsed = new URL(url)
    expect(parsed.origin + parsed.pathname).toBe('https://example.supabase.co/auth/v1/authorize')
    expect(parsed.searchParams.get('provider')).toBe('google')
    expect(parsed.searchParams.get('redirect_to')).toBe('http://localhost:3760/api/auth/callback')
    expect(parsed.searchParams.get('code_challenge')).toBe('challenge-abc')
    expect(parsed.searchParams.get('code_challenge_method')).toBe('s256')
    expect(parsed.searchParams.get('state')).toBe('state-xyz')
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

describe('auth server env & runtime flags', () => {
  it('defaults OAUTH_GOOGLE_ENABLED=false and APP_LOCALE=id', () => {
    expect(getAuthRuntimeFlags(undefined)).toEqual({
      oauthGoogleEnabled: false,
      appLocale: 'id',
    })
    expect(getAuthServerEnv({ SUPABASE_URL: 'https://example.supabase.co' })).toBeNull()

    const bindings: AuthBindings = {
      ...SUPABASE,
      SUPABASE_URL: 'https://example.supabase.co/',
      OAUTH_GOOGLE_ENABLED: 'true',
      APP_LOCALE: 'en',
    }
    expect(getAuthServerEnv(bindings)).toEqual({
      supabaseUrl: 'https://example.supabase.co',
      publishableKey: 'sb_publishable_test',
      oauthGoogleEnabled: true,
      appLocale: 'en',
    })
    expect(parseBooleanEnv('1')).toBe(true)
    expect(parseBooleanEnv('false')).toBe(false)
    expect(parseBooleanEnv(true)).toBe(true)
  })
})

const WEB = 'http://localhost:3760'

function authRequest(path: string, init?: RequestInit & { json?: unknown }) {
  const headers = new Headers(init?.headers)
  if (init?.json !== undefined) {
    headers.set('Content-Type', 'application/json')
  }
  return new Request(`${WEB}${path}`, {
    ...init,
    headers,
    body: init?.json === undefined ? init?.body : JSON.stringify(init.json),
  })
}

describe('auth BFF handlers (OAuth gate, PKCE state, i18n)', () => {
  it('includes oauthGoogleEnabled in GET /auth/session', async () => {
    const resDefault = await handleAuthSession({ request: authRequest('/auth/session') })
    expect(resDefault.status).toBe(200)
    expect(resDefault.headers.get('cache-control')).toBe('private, no-store')
    expect(await resDefault.json()).toMatchObject({
      authenticated: false,
      oauthGoogleEnabled: false,
    })

    const resEnabled = await handleAuthSession({
      request: authRequest('/auth/session'),
      bindings: { OAUTH_GOOGLE_ENABLED: 'true' },
    })
    expect(await resEnabled.json()).toMatchObject({
      authenticated: false,
      oauthGoogleEnabled: true,
    })
  })

  it('blocks Google OAuth start when OAUTH_GOOGLE_ENABLED is false (redirect for browser, 503 for JSON)', async () => {
    const bindings = { ...SUPABASE, OAUTH_GOOGLE_ENABLED: 'false' }

    const browserRes = await handleGoogleOAuthStart({
      request: authRequest('/auth/oauth/google/start'),
      bindings,
    })
    expect(browserRes.status).toBe(302)
    expect(browserRes.headers.get('location')).toBe('/login?error=config')

    const jsonRes = await handleGoogleOAuthStart({
      request: authRequest('/auth/oauth/google/start', { headers: { Accept: 'application/json' } }),
      bindings,
    })
    expect(jsonRes.status).toBe(503)
    expect(await jsonRes.json()).toEqual({
      error: getAuthMessages('id').auth.config,
      code: 'config',
    })
  })

  it('passes pkce.state into Google authorize URL and sets the PKCE cookie when enabled', async () => {
    const res = await handleGoogleOAuthStart({
      request: authRequest('/auth/oauth/google/start?redirect=/dashboard'),
      bindings: { ...SUPABASE, OAUTH_GOOGLE_ENABLED: 'true' },
    })
    expect(res.status).toBe(302)
    const location = res.headers.get('location')
    expect(location).toBeTruthy()
    const authorizeUrl = new URL(location!)
    expect(authorizeUrl.searchParams.get('redirect_to')).toBe(`${WEB}/api/auth/callback`)

    const pkceSet = res.headers
      .getSetCookie()
      .map(parseSetCookie)
      .find(({ name, value }) => name === PKCE_COOKIE_LOCAL && value !== '')
    expect(pkceSet).toBeTruthy()
    expect(pkceSet?.attrs).toEqual(expect.arrayContaining(['HttpOnly', 'SameSite=Lax']))
    const storedPkce = parsePkceCookiePayload(pkceSet?.value)
    expect(storedPkce?.flow).toBe('oauth')
    expect(storedPkce?.redirect).toBe('/dashboard')
    expect(authorizeUrl.searchParams.get('state')).toBe(storedPkce?.state)
  })

  it('builds redirectTo from the forwarded public web origin, not the Service Binding host', async () => {
    const res = await handleGoogleOAuthStart({
      request: new Request('https://babehwash-laundry-beta-api.internal/auth/oauth/google/start', {
        headers: { 'X-Forwarded-Host': 'app.example', 'X-Forwarded-Proto': 'https' },
      }),
      bindings: { ...SUPABASE, OAUTH_GOOGLE_ENABLED: 'true', WEB_ORIGIN: 'https://app.example' },
    })
    const authorizeUrl = new URL(res.headers.get('location')!)
    expect(authorizeUrl.searchParams.get('redirect_to')).toBe(
      'https://app.example/api/auth/callback',
    )
    const names = res.headers.getSetCookie().map((raw) => parseSetCookie(raw).name)
    expect(names).toContain(pkceCookieName(true))
  })

  it('strictly requires and compares state on /auth/callback for OAuth', async () => {
    const pkceCookie = `${PKCE_COOKIE_LOCAL}=${encodeURIComponent(
      serializePkceCookiePayload({
        state: 'expected-state',
        verifier: 'verifier-123',
        redirect: '/dashboard',
        flow: 'oauth',
      }),
    )}`
    const callback = (query: string) =>
      handleAuthCallback({
        request: authRequest(`/auth/callback?${query}`, { headers: { cookie: pkceCookie } }),
        bindings: SUPABASE,
      })

    // Missing state query param must be rejected.
    const missingStateRes = await callback('code=auth-code')
    expect(missingStateRes.status).toBe(302)
    expect(missingStateRes.headers.get('location')).toBe('/login?error=oauth_failed')
    expect(missingStateRes.headers.getSetCookie().length).toBeGreaterThan(0)

    // Mismatched state query param must be rejected.
    const badStateRes = await callback('code=auth-code&state=wrong-state')
    expect(badStateRes.status).toBe(302)
    expect(badStateRes.headers.get('location')).toBe('/login?error=oauth_failed')

    // Matching state + code exchanges PKCE and redirects to stored app path.
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      Response.json({
        access_token: encodeJwtPayload({ exp: Math.floor(Date.now() / 1000) + 3600 }),
        refresh_token: 'refresh-ok',
        expires_in: 3600,
      }),
    )
    const okRes = await callback('code=auth-code&state=expected-state')
    expect(fetchSpy).toHaveBeenCalledTimes(1)
    expect(okRes.status).toBe(302)
    expect(okRes.headers.get('location')).toBe('/dashboard')
    const cookies = okRes.headers.getSetCookie().map(parseSetCookie)
    expect(cookies.find(({ name }) => name === ACCESS_COOKIE_LOCAL)?.value).toBeTruthy()
    expect(cookies.find(({ name }) => name === REFRESH_COOKIE_LOCAL)?.value).toBe('refresh-ok')
  })

  it('rejects mutating requests from a foreign Origin with a csrf_forbidden envelope', async () => {
    const res = await handleAuthLogin({
      request: authRequest('/auth/login', {
        method: 'POST',
        headers: { Origin: 'https://evil.example' },
        json: { email: 'sari@example.com', password: 'password-123' },
      }),
      bindings: SUPABASE,
    })
    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({
      error: getAuthMessages('id').api.forbidden,
      code: 'csrf_forbidden',
    })
  })

  it('logs in, issues HttpOnly cookies as separate Set-Cookie headers, and never returns tokens', async () => {
    const access = encodeJwtPayload({ exp: Math.floor(Date.now() / 1000) + 3600 })
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      Response.json({
        access_token: access,
        refresh_token: 'refresh-login',
        expires_in: 3600,
        user: { email: 'Sari@Example.com' },
      }),
    )
    const res = await handleAuthLogin({
      request: authRequest('/auth/login', {
        method: 'POST',
        headers: { Origin: WEB },
        json: { email: 'sari@example.com', password: 'password-123' },
      }),
      bindings: SUPABASE,
    })
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('private, no-store')
    const body = await res.json()
    expect(body).toMatchObject({ authenticated: true, email: 'sari@example.com' })
    expect(JSON.stringify(body)).not.toContain(access)
    expect(JSON.stringify(body)).not.toContain('refresh-login')

    const cookies = res.headers.getSetCookie().map(parseSetCookie)
    const accessCookie = cookies.find(({ name, value }) => name === ACCESS_COOKIE_LOCAL && value)
    expect(accessCookie?.value).toBe(access)
    expect(accessCookie?.attrs).toEqual(expect.arrayContaining(['HttpOnly', 'Path=/']))
  })

  it('returns invalid_credentials code on bad login', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ msg: 'Invalid login credentials' }), { status: 400 }),
    )
    const res = await handleAuthLogin({
      request: authRequest('/auth/login', {
        method: 'POST',
        headers: { Origin: WEB },
        json: { email: 'sari@example.com', password: 'wrong-password' },
      }),
      bindings: SUPABASE,
    })
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({
      error: getAuthMessages('id').auth.credentials,
      code: 'invalid_credentials',
    })
  })

  it('clears every session cookie on logout', async () => {
    const res = await handleAuthLogout({
      request: authRequest('/auth/logout', { method: 'POST', headers: { Origin: WEB } }),
      bindings: SUPABASE,
    })
    expect(res.status).toBe(204)
    const names = res.headers.getSetCookie().map((raw) => parseSetCookie(raw).name)
    expect(names).toEqual(
      expect.arrayContaining([
        ACCESS_COOKIE_HOST,
        ACCESS_COOKIE_LOCAL,
        REFRESH_COOKIE_HOST,
        ORG_COOKIE_NAME,
        LEGACY_SESSION_COOKIE_NAME,
      ]),
    )
  })

  it('localizes rateLimited() and validation errors via APP_LOCALE', async () => {
    const bindings = { ...SUPABASE, APP_LOCALE: 'en' }

    // Invalid payload uses English validation message.
    const badRes = await handleAuthLogin({
      request: authRequest('/auth/login', {
        method: 'POST',
        headers: { Origin: WEB },
        json: { email: 'bad', password: 'short' },
      }),
      bindings,
    })
    expect(badRes.status).toBe(400)
    expect(await badRes.json()).toEqual({
      error: getAuthMessages('en').auth.validation,
      code: 'validation_failed',
    })

    // Trigger IP rate limit (>30 attempts in default window) to verify localized 429.
    let limitedRes: Response | null = null
    for (let i = 0; i < 35; i += 1) {
      limitedRes = await handleAuthLogin({
        request: authRequest('/auth/login', {
          method: 'POST',
          headers: { Origin: WEB, 'cf-connecting-ip': '203.0.113.9' },
          json: { email: 'bad', password: 'short' },
        }),
        bindings,
      })
      if (limitedRes.status === 429) break
    }
    expect(limitedRes?.status).toBe(429)
    expect(limitedRes?.headers.get('retry-after')).toBeTruthy()
    expect(await limitedRes?.json()).toEqual({
      error: getAuthMessages('en').auth.rateLimited,
      code: 'rate_limited',
    })
  })

  it('surfaces Supabase 429 rate limits on forgot-password', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error_code: 'over_email_send_rate_limit',
          msg: 'Email rate limit exceeded',
        }),
        { status: 429, headers: { 'Content-Type': 'application/json' } },
      ),
    )

    const res = await handleAuthForgotPassword({
      request: authRequest('/auth/forgot-password', {
        method: 'POST',
        headers: { Origin: WEB, 'cf-connecting-ip': '203.0.113.10' },
        json: { email: 'sari@example.com' },
      }),
      bindings: { ...SUPABASE, APP_LOCALE: 'id' },
    })
    expect(res.status).toBe(429)
    expect(await res.json()).toEqual({
      error: getAuthMessages('id').auth.rateLimited,
      code: 'rate_limited',
    })
  })
})

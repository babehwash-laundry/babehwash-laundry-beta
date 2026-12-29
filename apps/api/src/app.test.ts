import type { MeResponseDTO } from '@babehwash-laundry-beta/shared/auth'
import { Hono } from 'hono'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp } from './app'
import { ACCESS_COOKIE_LOCAL, REFRESH_COOKIE_LOCAL } from './auth/cookie-parse'
import { resetRateLimitStateForTests } from './auth/rate-limit'
import { resetRefreshLockForTests } from './auth/refresh-lock'
import { createMemoryRepository } from './db/memory-repository'
import type { ApiEnv } from './env'
import { captureAuthorization, requirePrincipal } from './middleware/auth'
import { rateLimit } from './middleware/rate-limit'
import { healthRoutes } from './routes/health'

const ORG_ID = '11111111-1111-4111-8111-111111111111'
const USER_ID = '22222222-2222-4222-8222-222222222222'
const OUTLET_ID = '33333333-3333-4333-8333-333333333333'
const MEMBER_ID = '44444444-4444-4444-8444-444444444444'

function makePrincipal(overrides?: Partial<MeResponseDTO>): MeResponseDTO {
  return {
    user: {
      id: USER_ID,
      email: 'owner@example.com',
      fullName: 'Owner',
      avatarPreset: 'preset-01',
      hasCustomAvatar: false,
      avatarUrl: '/avatars/preset-01.webp',
    },
    memberships: [
      {
        organizationId: ORG_ID,
        organizationName: 'Babehwash',
        role: 'owner',
      },
    ],
    activeOrganizationId: ORG_ID,
    ...overrides,
  }
}

describe('api hardening', () => {
  it('adds request id and security headers', async () => {
    const res = await createApp().request('/health')
    expect(res.status).toBe(200)
    expect(res.headers.get('X-Request-Id')).toBeTruthy()
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff')
    expect(res.headers.get('X-Frame-Options')).toBeTruthy()
  })

  it('honors incoming request id and logs structured JSON', async () => {
    const spy = vi.spyOn(console, 'log').mockImplementation(() => {})
    const res = await createApp().request('/health', { headers: { 'X-Request-Id': 'req-123' } })
    expect(res.headers.get('X-Request-Id')).toBe('req-123')
    const entry = JSON.parse(spy.mock.calls.at(-1)?.[0] as string)
    expect(entry).toMatchObject({
      requestId: 'req-123',
      method: 'GET',
      path: '/health',
      status: 200,
    })
    expect(typeof entry.durationMs).toBe('number')
    spy.mockRestore()
  })

  it('returns 503 on /health/ready without database', async () => {
    const res = await createApp().request('/health/ready')
    expect(res.status).toBe(503)
  })

  function readyApp(client: unknown) {
    const app = new Hono<ApiEnv>()
    app.use('*', async (c, next) => {
      c.set('getDatabase', () => ({ client }) as never)
      await next()
    })
    app.route('/', healthRoutes)
    return app
  }

  it('returns 200 on /health/ready when database is healthy', async () => {
    const res = await readyApp(async () => [{ '?column?': 1 }]).request('/health/ready')
    expect(res.status).toBe(200)
  })

  it('returns 503 on /health/ready when database query fails', async () => {
    const res = await readyApp(async () => {
      throw new Error('down')
    }).request('/health/ready')
    expect(res.status).toBe(503)
  })

  describe('rate limit', () => {
    function limited(success: boolean | 'throw', env?: object) {
      const app = new Hono<ApiEnv>()
      app.use('*', rateLimit())
      app.get('/x', (c) => c.text('ok'))
      const RATE_LIMITER = {
        limit: async () => {
          if (success === 'throw') throw new Error('boom')
          return { success }
        },
      }
      return app.request('/x', {}, env ?? { RATE_LIMITER })
    }

    it('passes through without binding', async () => {
      const app = new Hono<ApiEnv>()
      app.use('*', rateLimit())
      app.get('/x', (c) => c.text('ok'))
      expect((await app.request('/x')).status).toBe(200)
    })
    it('allows when under quota', async () => {
      expect((await limited(true)).status).toBe(200)
    })
    it('returns 429 with error body when exceeded', async () => {
      const res = await limited(false)
      expect(res.status).toBe(429)
      expect(await res.json()).toMatchObject({ error: { code: 'rate_limited' } })
    })
    it('fails open when binding throws', async () => {
      expect((await limited('throw')).status).toBe(200)
    })
  })
})

describe('api wiring (Wave 3 / Task 09)', () => {
  it('requires auth on legacy and /api/v1 organization laundry routes', async () => {
    const app = createApp()
    const paths = [
      `/organizations/${ORG_ID}/outlets`,
      `/api/v1/organizations/${ORG_ID}/outlets`,
      `/api/v1/organizations/${ORG_ID}/services`,
      `/api/v1/organizations/${ORG_ID}/inventory/items`,
      `/api/v1/organizations/${ORG_ID}/customers`,
      `/api/v1/organizations/${ORG_ID}/orders`,
      `/api/v1/organizations/${ORG_ID}/production/queue`,
      `/api/v1/organizations/${ORG_ID}/deliveries`,
    ]

    for (const path of paths) {
      const res = await app.request(path)
      expect(res.status, path).toBe(401)
    }
  })

  it('validates public receipt token on /public/receipts/:token and /api/v1/public/receipts/:token', async () => {
    const app = createApp()
    for (const path of ['/public/receipts/short', '/api/v1/public/receipts/short']) {
      const short = await app.request(path)
      expect(short.status, path).toBe(400)
      expect(await short.json()).toMatchObject({ error: { code: 'validation_error' } })
    }
  })

  it('GET /me returns role + outletId from membership bindings', async () => {
    const repository = createMemoryRepository({
      members: [
        {
          id: MEMBER_ID,
          organizationId: ORG_ID,
          userId: USER_ID,
          email: 'cashier@example.com',
          fullName: 'Kasir Ciputat',
          role: 'cashier',
          outletId: OUTLET_ID,
        },
      ],
    })

    const principal = makePrincipal({
      user: {
        id: USER_ID,
        email: 'cashier@example.com',
        fullName: 'Kasir Ciputat',
        avatarPreset: 'preset-01',
        hasCustomAvatar: false,
        avatarUrl: '/avatars/preset-01.webp',
      },
      memberships: [
        {
          organizationId: ORG_ID,
          organizationName: 'Babehwash',
          role: 'cashier',
        },
      ],
    })

    const app = createApp({
      repository,
      verifyAccessToken: async () => principal,
    })

    const res = await app.request('/me', {
      headers: { Authorization: 'Bearer test-token' },
    })
    expect(res.status).toBe(200)
    const body = (await res.json()) as MeResponseDTO
    expect(body.memberships).toEqual([
      {
        organizationId: ORG_ID,
        organizationName: 'Babehwash',
        role: 'cashier',
        outletId: OUTLET_ID,
      },
    ])
  })

  it('creates members with outletId via organization members route', async () => {
    const repository = createMemoryRepository({
      members: [
        {
          id: MEMBER_ID,
          organizationId: ORG_ID,
          userId: USER_ID,
          email: 'owner@example.com',
          fullName: 'Owner',
          role: 'owner',
          outletId: null,
        },
      ],
    })

    const app = createApp({
      repository,
      verifyAccessToken: async () => makePrincipal(),
    })

    const res = await app.request(`/organizations/${ORG_ID}/members`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer test-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: 'workshop@example.com',
        password: 'password123',
        fullName: 'Workshop Staff',
        role: 'workshop',
        outletId: OUTLET_ID,
      }),
    })

    expect(res.status).toBe(201)
    const body = await res.json()
    expect(body).toMatchObject({
      email: 'workshop@example.com',
      role: 'workshop',
      outletId: OUTLET_ID,
    })
  })
})

function jwt(payload: Record<string, unknown>): string {
  const segment = btoa(JSON.stringify(payload))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '')
  return `hdr.${segment}.sig`
}

const authEnv = {
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
  WEB_ORIGIN: 'http://localhost:3760',
}

afterEach(() => {
  resetRateLimitStateForTests()
  resetRefreshLockForTests()
  vi.restoreAllMocks()
})

describe('auth routes (/auth/*)', () => {
  it('serves GET /auth/session with no-store headers and the OAuth flag', async () => {
    const res = await createApp().request(
      '/auth/session',
      {},
      { ...authEnv, OAUTH_GOOGLE_ENABLED: 'true' },
    )
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('private, no-store')
    expect(await res.json()).toMatchObject({
      authenticated: false,
      email: null,
      oauthGoogleEnabled: true,
    })
  })

  it('rejects POST /auth/login from a foreign Origin with a csrf_forbidden envelope', async () => {
    const res = await createApp().request(
      '/auth/login',
      {
        method: 'POST',
        headers: { Origin: 'https://evil.example', 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'sari@example.com', password: 'password-123' }),
      },
      authEnv,
    )
    expect(res.status).toBe(403)
    expect(await res.json()).toMatchObject({ code: 'csrf_forbidden' })
  })

  it('logs in via POST /auth/login and sets HttpOnly cookies from the web origin', async () => {
    const access = jwt({ exp: Math.floor(Date.now() / 1000) + 3600, email: 'sari@example.com' })
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        Response.json({ access_token: access, refresh_token: 'refresh-1', expires_in: 3600 }),
      )
    const res = await createApp().request(
      'https://babehwash-laundry-beta-api.internal/auth/login',
      {
        method: 'POST',
        headers: {
          Origin: 'http://localhost:3760',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email: 'sari@example.com', password: 'password-123' }),
      },
      authEnv,
    )
    expect(res.status).toBe(200)
    const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('https://example.supabase.co/auth/v1/token?grant_type=password')
    expect(new Headers(init.headers).get('apikey')).toBe('sb_publishable_test')
    expect(await res.json()).toMatchObject({ authenticated: true, email: 'sari@example.com' })

    const cookies = res.headers.getSetCookie()
    expect(cookies.some((c) => c.startsWith(`${ACCESS_COOKIE_LOCAL}=${access}`))).toBe(true)
    expect(cookies.some((c) => c.startsWith(`${REFRESH_COOKIE_LOCAL}=refresh-1`))).toBe(true)
    for (const cookie of cookies.filter((c) => c.includes('refresh-1'))) {
      expect(cookie).toContain('HttpOnly')
    }
  })

  it('returns a config envelope when Supabase credentials are missing', async () => {
    const res = await createApp().request(
      '/auth/login',
      {
        method: 'POST',
        headers: { Origin: 'http://localhost:3760', 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'sari@example.com', password: 'password-123' }),
      },
      { WEB_ORIGIN: 'http://localhost:3760' },
    )
    expect(res.status).toBe(503)
    expect(await res.json()).toMatchObject({ code: 'config' })
  })

  it('clears cookies on POST /auth/logout', async () => {
    const res = await createApp().request(
      '/auth/logout',
      { method: 'POST', headers: { Origin: 'http://localhost:3760' } },
      authEnv,
    )
    expect(res.status).toBe(204)
    expect(res.headers.getSetCookie().length).toBeGreaterThan(5)
  })

  it('redirects to the login error page from /auth/callback without PKCE state', async () => {
    const res = await createApp().request('/auth/callback?code=abc', {}, authEnv)
    expect(res.status).toBe(302)
    expect(res.headers.get('location')).toBe('/login?error=pkce_missing')
  })

  it('redirects /auth/oauth/google/start to config error when OAuth is disabled', async () => {
    const res = await createApp().request('/auth/oauth/google/start', {}, authEnv)
    expect(res.status).toBe(302)
    expect(res.headers.get('location')).toBe('/login?error=config')
  })
})

describe('auth middleware (Bearer + HttpOnly cookie fallback)', () => {
  const principal: MeResponseDTO = makePrincipal({
    user: {
      id: USER_ID,
      email: 'sari@example.com',
      fullName: 'Sari',
      avatarPreset: 'preset-01',
      hasCustomAvatar: false,
      avatarUrl: null,
    },
    memberships: [],
    activeOrganizationId: null,
  })

  function protectedApp(tokens: string[]) {
    const app = new Hono<ApiEnv>()
    const verify = async (token: string) => {
      tokens.push(token)
      return token.startsWith('hdr.') || token === 'explicit' ? principal : null
    }
    app.use('*', captureAuthorization(verify))
    app.get('/protected', requirePrincipal(), (c) =>
      c.json({ email: c.get('principal')?.user.email, auth: c.req.header('Authorization') }),
    )
    return app
  }

  it('accepts an explicit Authorization Bearer header without touching cookies', async () => {
    const tokens: string[] = []
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const res = await protectedApp(tokens).request(
      '/protected',
      { headers: { Authorization: 'Bearer explicit', cookie: `${REFRESH_COOKIE_LOCAL}=r` } },
      authEnv,
    )
    expect(res.status).toBe(200)
    expect(tokens).toEqual(['explicit'])
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(res.headers.getSetCookie()).toEqual([])
  })

  it('uses a fresh access cookie as Bearer without refreshing', async () => {
    const tokens: string[] = []
    const access = jwt({ exp: Math.floor(Date.now() / 1000) + 3600 })
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const res = await protectedApp(tokens).request(
      '/protected',
      { headers: { cookie: `${ACCESS_COOKIE_LOCAL}=${access}; ${REFRESH_COOKIE_LOCAL}=r` } },
      authEnv,
    )
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ auth: `Bearer ${access}` })
    expect(tokens).toEqual([access])
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(res.headers.getSetCookie()).toEqual([])
  })

  it('refreshes a near-expiry access cookie once and attaches new Set-Cookie headers', async () => {
    const tokens: string[] = []
    const now = Math.floor(Date.now() / 1000)
    const stale = jwt({ exp: now + 5 })
    const rotated = jwt({ exp: now + 3600 })
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      Response.json({
        access_token: rotated,
        refresh_token: 'refresh-next',
        expires_at: now + 3600,
      }),
    )
    const res = await protectedApp(tokens).request(
      '/protected',
      {
        headers: {
          cookie: `${ACCESS_COOKIE_LOCAL}=${stale}; ${REFRESH_COOKIE_LOCAL}=refresh-old`,
          Origin: 'http://localhost:3760',
        },
      },
      authEnv,
    )
    expect(res.status).toBe(200)
    expect(fetchSpy).toHaveBeenCalledTimes(1)
    expect(tokens).toEqual([rotated])
    expect(res.headers.get('cache-control')).toBe('private, no-store')
    const cookies = res.headers.getSetCookie()
    expect(cookies.some((c) => c.startsWith(`${ACCESS_COOKIE_LOCAL}=${rotated}`))).toBe(true)
    expect(cookies.some((c) => c.startsWith(`${REFRESH_COOKIE_LOCAL}=refresh-next`))).toBe(true)
  })

  it('answers 401 and clears cookies when the refresh token is rejected', async () => {
    const tokens: string[] = []
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ msg: 'Invalid Refresh Token' }), { status: 400 }),
    )
    const res = await protectedApp(tokens).request(
      '/protected',
      { headers: { cookie: `${REFRESH_COOKIE_LOCAL}=refresh-revoked` } },
      authEnv,
    )
    expect(res.status).toBe(401)
    expect(tokens).toEqual([])
    const cookies = res.headers.getSetCookie()
    expect(
      cookies.some((c) => c.startsWith(`${REFRESH_COOKIE_LOCAL}=;`) && c.includes('Max-Age=0')),
    ).toBe(true)
  })

  it('does not refresh inside /auth/* (handlers own their cookies)', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const res = await createApp().request(
      '/auth/session',
      { headers: { cookie: `${REFRESH_COOKIE_LOCAL}=refresh-old` } },
      authEnv,
    )
    expect(res.status).toBe(200)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('still verifies the resource route JWT and rejects unauthenticated requests', async () => {
    const res = await createApp().request('/me', {}, authEnv)
    expect(res.status).toBe(401)
  })
})

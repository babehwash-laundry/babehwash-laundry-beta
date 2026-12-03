import type { MeResponseDTO } from '@babehwash-laundry-beta/shared/auth'
import { Hono } from 'hono'
import { describe, expect, it, vi } from 'vitest'
import { createApp } from './app'
import { createMemoryRepository } from './db/memory-repository'
import type { ApiEnv } from './env'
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

  it('validates public receipt token on /api/v1/public/receipts/:token', async () => {
    const app = createApp()
    const short = await app.request('/api/v1/public/receipts/short')
    expect(short.status).toBe(400)
    expect(await short.json()).toMatchObject({ error: { code: 'validation_error' } })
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

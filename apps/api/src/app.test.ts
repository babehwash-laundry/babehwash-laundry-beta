import { Hono } from 'hono'
import { describe, expect, it, vi } from 'vitest'
import { createApp } from './app'
import type { ApiEnv } from './env'
import { rateLimit } from './middleware/rate-limit'
import { healthRoutes } from './routes/health'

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

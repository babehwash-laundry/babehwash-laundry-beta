import { afterEach, describe, expect, it, vi } from 'vitest'
import { proxyToApi } from './api'
import { readSsrAccessTokenFromCookieHeader } from './ssr-data'
import { ACCESS_COOKIE_HOST, ACCESS_COOKIE_LOCAL } from '@/server/auth/cookie-parse'

function encodeJwtPayload(payload: Record<string, unknown>): string {
  const json = JSON.stringify(payload)
  const base64 = Buffer.from(json, 'utf-8').toString('base64url')
  return `hdr.${base64}.sig`
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('proxyToApi auth inject', () => {
  it('injects Bearer from access cookie and strips Cookie before upstream', async () => {
    const access = encodeJwtPayload({ exp: Math.floor(Date.now() / 1000) + 3600 })
    const bindingFetch = vi.fn(async (req: RequestInfo | URL) => {
      const forwarded = req as Request
      return new Response(
        JSON.stringify({
          auth: forwarded.headers.get('authorization'),
          cookie: forwarded.headers.get('cookie'),
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    })

    const incoming = new Request('https://web.example.com/api/me', {
      method: 'GET',
      headers: {
        cookie: `starter_access=${access}; starter_refresh=secret-refresh`,
        Authorization: 'Bearer client-should-not-win',
      },
    })

    const res = await proxyToApi({
      request: incoming,
      apiBindingOverride: { fetch: bindingFetch as typeof fetch },
      authHooks: {
        resolveAccess: async () => ({
          accessToken: access,
          didRefresh: false,
          refreshFailed: null,
        }),
      },
    })

    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('private, no-store')
    const body = (await res.json()) as { auth: string; cookie: string | null }
    expect(body.auth).toBe(`Bearer ${access}`)
    expect(body.cookie).toBeNull()
  })

  it('refreshes once on upstream 401 then retries with the rotated access token', async () => {
    const rotated = encodeJwtPayload({ exp: Math.floor(Date.now() / 1000) + 3600 })
    let calls = 0
    const bindingFetch = vi.fn(async (req: RequestInfo | URL) => {
      calls += 1
      const forwarded = req as Request
      const auth = forwarded.headers.get('authorization')
      if (calls === 1) {
        return new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401 })
      }
      return new Response(JSON.stringify({ auth }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    })

    const res = await proxyToApi({
      request: new Request('https://web.example.com/api/members', { method: 'GET' }),
      apiBindingOverride: { fetch: bindingFetch as typeof fetch },
      authHooks: {
        resolveAccess: async () => ({
          accessToken: 'stale-access',
          didRefresh: false,
          refreshFailed: null,
        }),
        refreshSession: async () => ({
          ok: true,
          tokens: {
            access_token: rotated,
            refresh_token: 'rotated-refresh',
            expires_at: Math.floor(Date.now() / 1000) + 3600,
          },
          expiresAt: Math.floor(Date.now() / 1000) + 3600,
        }),
      },
    })

    expect(bindingFetch).toHaveBeenCalledTimes(2)
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('private, no-store')
    const body = (await res.json()) as { auth: string }
    expect(body.auth).toBe(`Bearer ${rotated}`)
  })

  it('still forwards legacy Authorization when no access cookie is resolved', async () => {
    const bindingFetch = vi.fn(async (req: RequestInfo | URL) => {
      const forwarded = req as Request
      return new Response(
        JSON.stringify({
          url: forwarded.url,
          auth: forwarded.headers.get('authorization'),
          host: forwarded.headers.get('host'),
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
        },
      )
    })

    const incoming = new Request('https://web.example.com/api/me?check=1', {
      method: 'GET',
      headers: {
        Authorization: 'Bearer test-jwt',
        Host: 'web.example.com',
      },
    })

    const res = await proxyToApi({
      request: incoming,
      apiBindingOverride: { fetch: bindingFetch as typeof fetch },
      authHooks: {
        resolveAccess: async () => ({
          accessToken: null,
          didRefresh: false,
          refreshFailed: null,
        }),
      },
    })

    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('no-store')
    const body = (await res.json()) as { url: string; auth: string; host: string | null }
    expect(body.url).toBe('https://babehwash-laundry-beta-api.internal/me?check=1')
    expect(body.auth).toBe('Bearer test-jwt')
    expect(body.host).toBeNull()
  })
})

describe('SSR access cookie names', () => {
  it('reads __Host- and local BFF access cookies (not app_access_token)', () => {
    expect(readSsrAccessTokenFromCookieHeader('app_access_token=legacy')).toBeNull()
    expect(readSsrAccessTokenFromCookieHeader(`${ACCESS_COOKIE_LOCAL}=local-access`)).toBe(
      'local-access',
    )
    expect(readSsrAccessTokenFromCookieHeader(`${ACCESS_COOKIE_HOST}=host-access`)).toBe(
      'host-access',
    )
  })
})

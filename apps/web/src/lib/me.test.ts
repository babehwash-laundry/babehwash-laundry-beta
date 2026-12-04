import { QueryClient } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { sessionStore } from '../stores/session'
import { proxyToApi, resolveApiBaseUrl, stripApiPrefix } from './api'
import { loginCopy } from './login'
import {
  AuthRequestError,
  SessionExpiredError,
  clearCachedMeSnapshot,
  interpretMeResponse,
  meQueryOptions,
  readCachedMeSnapshot,
  writeCachedMeSnapshot,
} from './me'
import { meSnapshotStorageKey, type ClientSession } from './session'

function createMemoryStorage() {
  const store = new Map<string, string>()
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value)
    },
    removeItem: (key: string) => {
      store.delete(key)
    },
    dump: () => Object.fromEntries(store.entries()),
  }
}

afterEach(() => {
  sessionStore.current.set(null)
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const meBody = {
  user: {
    id: '10000000-0000-4000-8000-000000000002',
    email: 'owner@example.com',
    fullName: 'Sari Wulandari',
    avatarPreset: 'preset-01' as const,
    hasCustomAvatar: false,
    avatarUrl: '/avatars/preset-01.webp',
  },
  memberships: [
    {
      organizationId: '10000000-0000-4000-8000-000000000001',
      organizationName: 'PT Mandiri Multi Urenna Teknik',
      role: 'owner' as const,
    },
  ],
  activeOrganizationId: '10000000-0000-4000-8000-000000000001',
}

describe('interpretMeResponse', () => {
  it('reads valid profile response', async () => {
    const response = Response.json(meBody)
    await expect(interpretMeResponse(response)).resolves.toEqual(meBody)
  })

  it('treats 401 status as session expired', async () => {
    const response = new Response(
      JSON.stringify({ error: { code: 'unauthorized', message: 'Sesi tidak berlaku.' } }),
      {
        status: 401,
      },
    )
    await expect(interpretMeResponse(response)).rejects.toBeInstanceOf(SessionExpiredError)
  })

  it('treats 403 status as access denied', async () => {
    const response = new Response(
      JSON.stringify({ error: { code: 'forbidden', message: 'Ditolak.' } }),
      { status: 403 },
    )
    await expect(interpretMeResponse(response)).rejects.toThrow(loginCopy.forbidden)
  })

  it('handles API without JWT verification configured', async () => {
    const response = new Response(null, { status: 501 })
    await expect(interpretMeResponse(response)).rejects.toThrow(loginCopy.profileUnavailable)
  })

  it('rejects response body that does not match schema', async () => {
    const response = Response.json({ user: { id: 'bukan-uuid' } })
    await expect(interpretMeResponse(response)).rejects.toBeInstanceOf(AuthRequestError)
  })
})

describe('sessionStorage MeResponse snapshot & non-blocking meQueryOptions', () => {
  it('persists MeResponse snapshot without storing access tokens', () => {
    const storage = createMemoryStorage()
    const exp = 1_900_000_000
    const session: ClientSession = {
      email: meBody.user.email,
      expiresAt: exp,
      organizationId: meBody.activeOrganizationId,
    }

    writeCachedMeSnapshot(meBody, session, storage)
    const raw = storage.getItem(meSnapshotStorageKey)
    expect(raw).toBeTruthy()
    expect(raw).not.toMatch(/eyJ/)

    const loaded = readCachedMeSnapshot({
      session,
      storage,
      now: (exp - 60) * 1000,
    })
    expect(loaded).toEqual(meBody)

    const expired = readCachedMeSnapshot({
      session,
      storage,
      now: exp * 1000,
    })
    expect(expired).toBeUndefined()
    expect(storage.getItem(meSnapshotStorageKey)).toBeNull()
  })

  it('rejects snapshot when email changes', () => {
    const storage = createMemoryStorage()
    const exp = 1_900_000_000
    const session1: ClientSession = {
      email: meBody.user.email,
      expiresAt: exp,
      organizationId: null,
    }
    writeCachedMeSnapshot(meBody, session1, storage)

    expect(
      readCachedMeSnapshot({
        session: {
          email: 'other@example.com',
          expiresAt: exp,
          organizationId: null,
        },
        storage,
        now: (exp - 60) * 1000,
      }),
    ).toBeUndefined()

    clearCachedMeSnapshot(storage)
    expect(storage.getItem(meSnapshotStorageKey)).toBeNull()
  })

  it('meQueryOptions uses initialDataUpdatedAt 0 so ensureQueryData resolves instantly when snapshot is available', async () => {
    const storage = createMemoryStorage()
    const exp = Math.floor(Date.now() / 1000) + 3600
    const session: ClientSession = {
      email: meBody.user.email,
      expiresAt: exp,
      organizationId: null,
    }
    sessionStore.current.set(session)
    vi.stubGlobal('window', { sessionStorage: storage })
    writeCachedMeSnapshot(meBody, session, storage)

    const fetchMock = vi.spyOn(globalThis, 'fetch')

    const queryClient = new QueryClient({
      defaultOptions: { queries: { staleTime: 30_000 } },
    })
    const options = meQueryOptions()
    expect(options.initialDataUpdatedAt).toBe(0)

    const resolved = await queryClient.ensureQueryData(options)
    expect(resolved).toEqual(meBody)
    expect(fetchMock).not.toHaveBeenCalled()
    expect(queryClient.getQueryState(options.queryKey)?.dataUpdatedAt).toBe(0)
  })
})

describe('Same-Origin API Proxy (/api/*) & resolveApiBaseUrl', () => {
  it('supports VITE_API_URL=/api and strips trailing slashes', () => {
    expect(resolveApiBaseUrl('/api')).toBe('/api')
    expect(resolveApiBaseUrl('/api/')).toBe('/api')
    expect(resolveApiBaseUrl('https://api.example.com/')).toBe('https://api.example.com')
    expect(resolveApiBaseUrl('')).toBe('http://localhost:3761')
    expect(stripApiPrefix('/api/me')).toBe('/me')
    expect(stripApiPrefix('/api/organizations/123/transactions')).toBe(
      '/organizations/123/transactions',
    )
  })

  it('forwards requests to API Service Binding when available and falls back to localhost:3761 otherwise', async () => {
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
    })
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('no-store')
    const body = (await res.json()) as { url: string; auth: string; host: string | null }
    expect(body.url).toBe('https://babehwash-laundry-beta-api.internal/me?check=1')
    expect(body.auth).toBe('Bearer test-jwt')
    expect(body.host).toBeNull()
  })
})

import { describe, expect, it } from 'vitest'
import { createAuthRestClient } from './auth-rest'

describe('auth REST client', () => {
  it('posts password grant with apikey publishable header', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = []
    const fetchImpl: typeof fetch = async (input, init) => {
      calls.push({ url: String(input), init })
      return Response.json({
        access_token: 'access',
        refresh_token: 'refresh',
        expires_in: 3600,
        expires_at: 1_800_000_000,
        user: { email: 'sari@example.com' },
      })
    }

    const client = createAuthRestClient(
      {
        supabaseUrl: 'https://example.supabase.co',
        publishableKey: 'sb_publishable_test',
      },
      { fetchImpl },
    )

    const result = await client.passwordGrant('sari@example.com', 'password1')
    expect(result.ok).toBe(true)
    expect(calls).toHaveLength(1)
    expect(calls[0]!.url).toBe('https://example.supabase.co/auth/v1/token?grant_type=password')
    expect(calls[0]!.init?.method).toBe('POST')
    const headers = new Headers(calls[0]!.init?.headers)
    expect(headers.get('apikey')).toBe('sb_publishable_test')
    expect(headers.get('Authorization')).toBeNull()
  })

  it('sends refresh_token grant body', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = []
    const fetchImpl: typeof fetch = async (input, init) => {
      calls.push({ url: String(input), init })
      return Response.json({
        access_token: 'access-2',
        refresh_token: 'refresh-2',
        expires_in: 3600,
      })
    }
    const client = createAuthRestClient(
      {
        supabaseUrl: 'https://example.supabase.co',
        publishableKey: 'sb_publishable_test',
      },
      { fetchImpl },
    )

    const result = await client.refreshGrant('refresh-1')
    expect(result.ok).toBe(true)
    expect(JSON.parse(String(calls[0]!.init?.body))).toEqual({ refresh_token: 'refresh-1' })
  })
})

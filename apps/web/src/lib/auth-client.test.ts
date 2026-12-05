import { afterEach, describe, expect, it, vi } from 'vitest'
import { sessionStore } from '@/stores/session'
import {
  applyPublicSession,
  requestPasswordReset,
  restoreSession,
  signIn,
  signOut,
  signUp,
} from './auth-client'
import { authFlowCopy, loginCopy, LoginError } from './login'

const meBody = {
  user: {
    id: '10000000-0000-4000-8000-000000000002',
    email: 'sari@example.com',
    fullName: 'Sari',
    avatarPreset: 'preset-01' as const,
    hasCustomAvatar: false,
    avatarUrl: '/avatars/preset-01.webp',
  },
  memberships: [
    {
      organizationId: '10000000-0000-4000-8000-000000000001',
      organizationName: 'Org',
      role: 'owner' as const,
    },
  ],
  activeOrganizationId: '10000000-0000-4000-8000-000000000001',
}

afterEach(() => {
  sessionStore.current.set(null)
  vi.restoreAllMocks()
})

describe('auth-client BFF transport', () => {
  it('signIn posts to /api/auth/login with credentials and stores metadata only', async () => {
    const exp = Math.floor(Date.now() / 1000) + 3600
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            authenticated: true,
            email: 'sari@example.com',
            expiresAt: exp,
            organizationId: null,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(meBody), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )

    const result = await signIn('sari@example.com', 'password12')

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/api/auth/login',
      expect.objectContaining({
        method: 'POST',
        credentials: 'same-origin',
        body: JSON.stringify({ email: 'sari@example.com', password: 'password12' }),
      }),
    )
    expect(result.session).toEqual({
      email: 'sari@example.com',
      expiresAt: exp,
      organizationId: meBody.activeOrganizationId,
    })
    expect(result.session).not.toHaveProperty('accessToken')
    expect(sessionStore.current.peek()).toEqual(result.session)
  })

  it('signIn maps 401 to credentials LoginError', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ error: 'Invalid email or password' }), { status: 401 }),
    )

    await expect(signIn('sari@example.com', 'badpass12')).rejects.toMatchObject({
      name: 'LoginError',
      kind: 'credentials',
    } satisfies Partial<LoginError>)
  })

  it('restoreSession reads /api/auth/session and refreshes when near expiry', async () => {
    const exp = Math.floor(Date.now() / 1000) + 30
    const refreshedExp = Math.floor(Date.now() / 1000) + 3600
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            authenticated: true,
            email: 'sari@example.com',
            expiresAt: exp,
            organizationId: null,
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            authenticated: true,
            email: 'sari@example.com',
            expiresAt: refreshedExp,
            organizationId: null,
          }),
          { status: 200 },
        ),
      )

    const restored = await restoreSession()
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/auth/session')
    expect(fetchMock.mock.calls[1]?.[0]).toBe('/api/auth/refresh')
    expect(restored.session?.expiresAt).toBe(refreshedExp)
    expect(restored.expired).toBe(false)
  })

  it('signUp and requestPasswordReset hit BFF endpoints', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            authenticated: false,
            requiresConfirmation: true,
            email: 'sari@example.com',
            expiresAt: null,
            organizationId: null,
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }))

    await expect(signUp('sari@example.com', 'password12')).resolves.toEqual({
      requiresConfirmation: true,
    })
    await requestPasswordReset('sari@example.com')

    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/auth/signup')
    expect(fetchMock.mock.calls[1]?.[0]).toBe('/api/auth/forgot-password')
  })

  it('signUp maps JSON 503 config error to config LoginError with auth copy', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({ code: 'config', error: 'Konfigurasi autentikasi belum lengkap.' }),
        { status: 503, headers: { 'Content-Type': 'application/json' } },
      ),
    )

    await expect(signUp('sari@example.com', 'password12')).rejects.toMatchObject({
      name: 'LoginError',
      kind: 'config',
      message: loginCopy.config,
    } satisfies Partial<LoginError>)
  })

  it('signUp maps plain-text 503 proxy error to network LoginError', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('Worker "babehwash-laundry-beta-api" not found.', {
        status: 503,
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
      }),
    )

    await expect(signUp('sari@example.com', 'password12')).rejects.toMatchObject({
      name: 'LoginError',
      kind: 'network',
      message: loginCopy.network,
    } satisfies Partial<LoginError>)
  })

  it('signUp surfaces signup-specific error message on 400/422 instead of login credentials copy', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ error: 'Email sudah terdaftar.' }), {
        status: 422,
        headers: { 'Content-Type': 'application/json' },
      }),
    )

    await expect(signUp('sari@example.com', 'password12')).rejects.toThrow('Email sudah terdaftar.')

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({}), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      }),
    )

    await expect(signUp('sari@example.com', 'password12')).rejects.toThrow(
      authFlowCopy.signupFailed,
    )
  })

  it('requestPasswordReset maps 503 config vs non-JSON 503 network errors', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ code: 'config', error: 'Not configured' }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      }),
    )

    await expect(requestPasswordReset('sari@example.com')).rejects.toMatchObject({
      name: 'LoginError',
      kind: 'config',
    } satisfies Partial<LoginError>)

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response('Worker "babehwash-laundry-beta-api" not found.', {
        status: 503,
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
      }),
    )

    await expect(requestPasswordReset('sari@example.com')).rejects.toMatchObject({
      name: 'LoginError',
      kind: 'network',
    } satisfies Partial<LoginError>)
  })

  it('signOut posts logout and clears metadata', async () => {
    sessionStore.current.set({
      email: 'sari@example.com',
      expiresAt: 1_900_000_000,
      organizationId: null,
    })
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(null, { status: 204 }))

    await signOut()
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/logout',
      expect.objectContaining({ method: 'POST', credentials: 'same-origin' }),
    )
    expect(sessionStore.current.peek()).toBeNull()
  })

  it('applyPublicSession rejects expired metadata', () => {
    expect(
      applyPublicSession({
        authenticated: true,
        email: 'sari@example.com',
        expiresAt: Math.floor(Date.now() / 1000) - 10,
        organizationId: null,
      }),
    ).toBeNull()
    expect(sessionStore.current.peek()).toBeNull()
  })
})

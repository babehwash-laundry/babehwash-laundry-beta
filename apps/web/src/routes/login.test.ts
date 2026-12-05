import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockRestoreSession = vi.fn()
const mockSignOut = vi.fn()

vi.mock('@/lib/auth-client', () => ({
  restoreSession: () => mockRestoreSession(),
  signIn: vi.fn(),
  signOut: () => mockSignOut(),
}))

import { Route } from './login'

describe('login route beforeLoad', () => {
  beforeEach(() => {
    mockRestoreSession.mockReset()
    mockSignOut.mockReset()
    mockSignOut.mockResolvedValue(undefined)
  })

  it('clears HttpOnly session via signOut and stays on /login when reason is session-expired', async () => {
    const beforeLoad = Route.options.beforeLoad as (ctx: {
      search: { reason?: 'session-expired'; redirect?: string }
    }) => Promise<unknown>

    await expect(
      beforeLoad({ search: { reason: 'session-expired', redirect: '/orders' } }),
    ).resolves.toBeUndefined()

    expect(mockSignOut).toHaveBeenCalledTimes(1)
    expect(mockRestoreSession).not.toHaveBeenCalled()
  })

  it('redirects authenticated user to safe redirect target when reason is not session-expired', async () => {
    mockRestoreSession.mockResolvedValue({
      session: {
        accessToken: 'cookie-session',
        expiresAt: Math.floor(Date.now() / 1000) + 3600,
        userId: 'user-1',
        email: 'owner@babehwash.test',
      },
      expired: false,
    })

    const beforeLoad = Route.options.beforeLoad as (ctx: {
      search: { reason?: 'session-expired'; redirect?: string }
    }) => Promise<unknown>

    await expect(beforeLoad({ search: { redirect: '/orders' } })).rejects.toMatchObject({
      options: expect.objectContaining({
        href: '/orders',
        replace: true,
      }),
    })

    expect(mockSignOut).not.toHaveBeenCalled()
    expect(mockRestoreSession).toHaveBeenCalledTimes(1)
  })
})

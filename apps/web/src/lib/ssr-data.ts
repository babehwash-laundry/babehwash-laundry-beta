import type { MeResponseDTO } from '@babehwash-laundry-beta/shared/auth'
import { createServerFn } from '@tanstack/react-start'
import { getRequest, getRequestHeader } from '@tanstack/react-start/server'
import {
  ACCESS_COOKIE_HOST,
  ACCESS_COOKIE_LOCAL,
  parseNamedCookie,
} from '@/server/auth/cookie-parse'
import { resolveProxyAccessToken } from '@/server/auth/refresh-lock'

export type SsrBootstrap = {
  me: MeResponseDTO | null
}

function parseCookie(cookieHeader: string | undefined, name: string): string | null {
  return parseNamedCookie(cookieHeader, name) ?? null
}

/** Prefer BFF access cookie names (`__Host-babehwash_access` / `babehwash_access`). */
export function readSsrAccessTokenFromCookieHeader(
  cookieHeader: string | undefined,
): string | null {
  return (
    parseCookie(cookieHeader, ACCESS_COOKIE_HOST) ?? parseCookie(cookieHeader, ACCESS_COOKIE_LOCAL)
  )
}

export const getSsrSidebarOpen = createServerFn({ method: 'GET' }).handler(async () => {
  const cookieHeader = getRequestHeader('cookie')
  const value = parseCookie(cookieHeader, 'sidebar:state')
  if (value === 'false') return false
  return true
})

export const getSsrBootstrap = createServerFn({ method: 'GET' }).handler(
  async (): Promise<SsrBootstrap> => {
    let request: Request
    try {
      request = getRequest()
    } catch {
      const cookieHeader = getRequestHeader('cookie')
      request = new Request('http://localhost/', {
        headers: cookieHeader ? { cookie: cookieHeader } : {},
      })
    }

    const resolved = await resolveProxyAccessToken(request)
    if (!resolved.accessToken) return { me: null }

    const apiBase = process.env.VITE_API_URL?.replace(/\/+$/, '') || 'http://localhost:3761'

    try {
      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), 1500)
      const res = await fetch(`${apiBase}/me`, {
        headers: { Authorization: `Bearer ${resolved.accessToken}` },
        signal: controller.signal,
      })
      clearTimeout(timeout)
      if (!res.ok) return { me: null }
      const me = (await res.json()) as MeResponseDTO
      return { me }
    } catch {
      return { me: null }
    }
  },
)

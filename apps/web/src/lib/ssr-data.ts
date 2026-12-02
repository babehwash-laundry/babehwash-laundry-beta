import type { MeResponseDTO } from '@babehwash-laundry-beta/shared/auth'
import { createServerFn } from '@tanstack/react-start'
import { getRequestHeader } from '@tanstack/react-start/server'

export type SsrBootstrap = {
  me: MeResponseDTO | null
}

function parseCookie(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null
  for (const part of cookieHeader.split(';')) {
    const [rawKey, ...rest] = part.trim().split('=')
    if (rawKey === name) {
      return decodeURIComponent(rest.join('='))
    }
  }
  return null
}

export const getSsrSidebarOpen = createServerFn({ method: 'GET' }).handler(async () => {
  const cookieHeader = getRequestHeader('cookie')
  const value = parseCookie(cookieHeader, 'sidebar:state')
  if (value === 'false') return false
  return true
})

export const getSsrBootstrap = createServerFn({ method: 'GET' }).handler(
  async (): Promise<SsrBootstrap> => {
    const cookieHeader = getRequestHeader('cookie')
    const token = parseCookie(cookieHeader, 'app_access_token')
    if (!token) return { me: null }

    const apiBase = process.env.VITE_API_URL?.replace(/\/+$/, '') || 'http://localhost:3761'

    try {
      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), 1500)
      const res = await fetch(`${apiBase}/me`, {
        headers: { Authorization: `Bearer ${token}` },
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

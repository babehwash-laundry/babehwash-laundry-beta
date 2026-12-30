import { mePath, type MeResponseDTO } from '@babehwash-laundry-beta/shared/auth'
import { createServerFn } from '@tanstack/react-start'
import { getRequest, getRequestHeader } from '@tanstack/react-start/server'
import { extractApiEnvBindings, fetchApiUpstream, type ApiServiceBinding } from './api'

export type SsrBootstrap = {
  me: MeResponseDTO | null
}

function parseNamedCookie(cookieHeader: string | null | undefined, name: string): string | null {
  if (!cookieHeader) return null
  for (const part of cookieHeader.split(';')) {
    const [rawKey, ...rest] = part.trim().split('=')
    if (rawKey !== name) continue
    const rawValue = rest.join('=')
    try {
      return decodeURIComponent(rawValue)
    } catch {
      return rawValue
    }
  }
  return null
}

export const getSsrSidebarOpen = createServerFn({ method: 'GET' }).handler(async () => {
  const cookieHeader = getRequestHeader('cookie')
  const value = parseNamedCookie(cookieHeader, 'babehwash_laundry_beta_sidebar_open')
  if (value === 'false') return false
  return true
})

/**
 * Fetch SSR `/me` bootstrap from `apps/api` via Service Binding (or `API_ORIGIN`),
 * forwarding the incoming request `Cookie` header without reading or decoding auth tokens in `apps/web`.
 */
export async function fetchSsrBootstrap({
  request,
  apiBindingOverride,
  apiOriginOverride,
}: {
  request: Request
  apiBindingOverride?: ApiServiceBinding | null
  apiOriginOverride?: string | null
}): Promise<SsrBootstrap> {
  const cookieHeader = request.headers.get('cookie')
  if (!cookieHeader) return { me: null }

  const headers = new Headers()
  headers.set('cookie', cookieHeader)

  try {
    const incomingUrl = new URL(request.url)
    if (incomingUrl.host) headers.set('x-forwarded-host', incomingUrl.host)
    if (incomingUrl.protocol) {
      headers.set('x-forwarded-proto', incomingUrl.protocol.replace(/:$/, ''))
    }
  } catch {
    // Ignore malformed request URL in synthetic contexts.
  }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 1500)

  try {
    const res = await fetchApiUpstream({
      path: mePath,
      method: 'GET',
      headers,
      apiBindingOverride,
      apiOriginOverride,
      signal: controller.signal,
    })
    if (!res.ok) return { me: null }
    const me = (await res.json()) as MeResponseDTO
    return { me }
  } catch {
    return { me: null }
  } finally {
    clearTimeout(timeout)
  }
}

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

    let cfEnv: unknown
    try {
      cfEnv = (await import('cloudflare:workers')).env
    } catch {
      // Outside Cloudflare Workers (local Vite / tests) — fall back to process.env.API_ORIGIN.
    }

    const { apiBinding, apiOrigin } = extractApiEnvBindings(cfEnv)
    return fetchSsrBootstrap({
      request,
      apiBindingOverride: apiBinding,
      apiOriginOverride: apiOrigin,
    })
  },
)

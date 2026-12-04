import { AUTH_NO_STORE_HEADERS } from '@/server/auth/responses'
import {
  refreshSessionSerialized,
  resolveProxyAccessToken,
  type ResolveProxyAccessResult,
  type SerializedRefreshResult,
} from '@/server/auth/refresh-lock'
import { clearSessionCookies } from '@/server/auth/session'

const defaultApiUrl = 'http://localhost:3761'
const LOCAL_API_ORIGIN = 'http://localhost:3761'
const SERVICE_BINDING_ORIGIN = 'https://babehwash-laundry-beta-api.internal'

export type ApiServiceBinding = {
  fetch: typeof fetch
}

export type ProxyAuthHooks = {
  resolveAccess?: (request: Request) => Promise<ResolveProxyAccessResult>
  refreshSession?: (request: Request) => Promise<SerializedRefreshResult>
  clearSession?: (request: Request) => void
}

export function resolveApiBaseUrl(rawUrl: string | undefined): string {
  const trimmed = rawUrl?.trim()
  const configured = trimmed && trimmed.length > 0 ? trimmed : defaultApiUrl
  return configured.replace(/\/+$/, '')
}

export function getApiBaseUrl(): string {
  return resolveApiBaseUrl(import.meta.env.VITE_API_URL)
}

export function stripApiPrefix(pathname: string): string {
  const stripped = pathname.replace(/^\/api(?=\/|$)/, '')
  return stripped.startsWith('/') ? stripped : `/${stripped}`
}

function applyNoStore(headers: Headers) {
  headers.set('Cache-Control', AUTH_NO_STORE_HEADERS['Cache-Control'])
  headers.set('Pragma', AUTH_NO_STORE_HEADERS.Pragma)
}

function safeClearSession(request: Request, clearSession: (request: Request) => void) {
  try {
    clearSession(request)
  } catch {
    // Outside TanStack Start ALS (unit tests).
  }
}

function buildUpstreamHeaders(request: Request, accessToken: string | null): Headers {
  const headers = new Headers(request.headers)
  headers.delete('host')
  // NEVER forward browser Cookie jar (refresh token) to the API worker.
  headers.delete('cookie')

  if (accessToken) {
    headers.set('Authorization', `Bearer ${accessToken}`)
  }

  return headers
}

async function fetchUpstream({
  strippedPath,
  search,
  method,
  headers,
  body,
  apiBinding,
}: {
  strippedPath: string
  search: string
  method: string
  headers: Headers
  body: ArrayBuffer | undefined
  apiBinding: ApiServiceBinding | null
}): Promise<Response> {
  const init: RequestInit = {
    method,
    headers,
    body: body && body.byteLength > 0 ? body : undefined,
    redirect: 'manual',
  }

  if (apiBinding && typeof apiBinding.fetch === 'function') {
    return apiBinding.fetch(new Request(`${SERVICE_BINDING_ORIGIN}${strippedPath}${search}`, init))
  }

  return fetch(`${LOCAL_API_ORIGIN}${strippedPath}${search}`, init)
}

function sessionErrorResponse(status: number, message: string): Response {
  const headers = new Headers(AUTH_NO_STORE_HEADERS)
  headers.set('Content-Type', 'application/json')
  return new Response(JSON.stringify({ error: message }), { status, headers })
}

/**
 * Same-origin `/api/$` proxy: read access cookie, serialize refresh when near-expiry
 * or upstream 401, inject Bearer, strip Cookie, and mark session-touching responses
 * `Cache-Control: private, no-store`.
 */
export async function proxyToApi({
  request,
  apiBindingOverride,
  authHooks,
}: {
  request: Request
  apiBindingOverride?: ApiServiceBinding | null
  authHooks?: ProxyAuthHooks
}): Promise<Response> {
  const resolveAccess = authHooks?.resolveAccess ?? resolveProxyAccessToken
  const refreshSession = authHooks?.refreshSession ?? refreshSessionSerialized
  const clearSession = authHooks?.clearSession ?? clearSessionCookies

  const incomingUrl = new URL(request.url)
  const strippedPath = stripApiPrefix(incomingUrl.pathname)
  const search = incomingUrl.search

  const method = request.method.toUpperCase()
  const hasBody = method !== 'GET' && method !== 'HEAD'
  const rawBody = hasBody ? await request.arrayBuffer() : undefined

  const accessResolution = await resolveAccess(request)
  if (accessResolution.refreshFailed && !accessResolution.accessToken) {
    return sessionErrorResponse(
      accessResolution.refreshFailed.status,
      accessResolution.refreshFailed.message,
    )
  }

  let accessToken = accessResolution.accessToken
  let didRefresh = accessResolution.didRefresh
  let headers = buildUpstreamHeaders(request, accessToken)

  const apiBinding = apiBindingOverride ?? null
  let upstreamResponse = await fetchUpstream({
    strippedPath,
    search,
    method,
    headers,
    body: rawBody,
    apiBinding,
  })

  // One serialized refresh + retry on upstream 401 when we have not already refreshed.
  if (upstreamResponse.status === 401 && !didRefresh) {
    const refreshed = await refreshSession(request)
    if (refreshed.ok) {
      accessToken = refreshed.tokens.access_token
      didRefresh = true
      headers = buildUpstreamHeaders(request, accessToken)
      upstreamResponse = await fetchUpstream({
        strippedPath,
        search,
        method,
        headers,
        body: rawBody,
        apiBinding,
      })
    } else if (refreshed.status === 401 || refreshed.status === 429) {
      safeClearSession(request, clearSession)
      // Drain upstream body before replacing the response.
      await upstreamResponse.arrayBuffer().catch(() => undefined)
      return sessionErrorResponse(refreshed.status, refreshed.message)
    }
  } else if (upstreamResponse.status === 401 && didRefresh) {
    safeClearSession(request, clearSession)
  }

  const responseHeaders = new Headers(upstreamResponse.headers)
  if (didRefresh || accessToken) {
    applyNoStore(responseHeaders)
  }

  return new Response(upstreamResponse.body, {
    status: upstreamResponse.status,
    statusText: upstreamResponse.statusText,
    headers: responseHeaders,
  })
}

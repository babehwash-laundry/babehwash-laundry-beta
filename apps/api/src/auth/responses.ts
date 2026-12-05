import type { AuthErrorCode } from './contracts'
import { appendSetCookies } from './cookies'

export const AUTH_NO_STORE_HEADERS = {
  'Cache-Control': 'private, no-store',
  Pragma: 'no-store',
} as const

function noStoreHeaders(extraHeaders?: HeadersInit): Headers {
  const headers = new Headers(AUTH_NO_STORE_HEADERS)
  if (extraHeaders) {
    new Headers(extraHeaders).forEach((value, key) => {
      headers.set(key, value)
    })
  }
  return headers
}

/** `jar` entries are appended as separate `Set-Cookie` headers. */
export function jsonNoStore(
  body: unknown,
  status = 200,
  extraHeaders?: HeadersInit,
  jar?: readonly string[],
): Response {
  const headers = noStoreHeaders(extraHeaders)
  headers.set('Content-Type', 'application/json')
  if (jar) appendSetCookies(headers, jar)
  return new Response(JSON.stringify(body), { status, headers })
}

/** Standard auth BFF error envelope (`{ error, code }`). */
export function errorNoStore(
  message: string,
  status: number,
  code?: AuthErrorCode,
  options?: { authenticated?: boolean; extraHeaders?: HeadersInit; jar?: readonly string[] },
): Response {
  return jsonNoStore(
    {
      error: message,
      ...(code ? { code } : {}),
      ...(options?.authenticated === undefined ? {} : { authenticated: options.authenticated }),
    },
    status,
    options?.extraHeaders,
    options?.jar,
  )
}

export function noContentNoStore(extraHeaders?: HeadersInit, jar?: readonly string[]): Response {
  const headers = noStoreHeaders(extraHeaders)
  if (jar) appendSetCookies(headers, jar)
  return new Response(null, { status: 204, headers })
}

export function redirectNoStore(location: string, status = 302, jar?: readonly string[]): Response {
  const headers = new Headers(AUTH_NO_STORE_HEADERS)
  headers.set('Location', location)
  if (jar) appendSetCookies(headers, jar)
  return new Response(null, { status, headers })
}

export function rateLimitedNoStore(
  message: string,
  retryAfterSec?: number,
  jar?: readonly string[],
): Response {
  return errorNoStore(message, 429, 'rate_limited', {
    extraHeaders:
      retryAfterSec === undefined ? undefined : { 'Retry-After': String(retryAfterSec) },
    jar,
  })
}

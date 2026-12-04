export const AUTH_NO_STORE_HEADERS = {
  'Cache-Control': 'private, no-store',
  Pragma: 'no-store',
} as const

export function jsonNoStore(body: unknown, status = 200, extraHeaders?: HeadersInit): Response {
  const headers = new Headers(AUTH_NO_STORE_HEADERS)
  headers.set('Content-Type', 'application/json')
  if (extraHeaders) {
    new Headers(extraHeaders).forEach((value, key) => {
      headers.set(key, value)
    })
  }
  return new Response(JSON.stringify(body), { status, headers })
}

export function noContentNoStore(extraHeaders?: HeadersInit): Response {
  const headers = new Headers(AUTH_NO_STORE_HEADERS)
  if (extraHeaders) {
    new Headers(extraHeaders).forEach((value, key) => {
      headers.set(key, value)
    })
  }
  return new Response(null, { status: 204, headers })
}

export function redirectNoStore(location: string, status = 302): Response {
  const headers = new Headers(AUTH_NO_STORE_HEADERS)
  headers.set('Location', location)
  return new Response(null, { status, headers })
}

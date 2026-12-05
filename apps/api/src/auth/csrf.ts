/**
 * Origin handling for the API-owned Auth BFF (ADR 0010).
 *
 * Requests reach `apps/api` through the `apps/web` Service Binding, so `request.url` carries an
 * internal worker host. The public web origin is therefore derived from the headers `apps/web`
 * forwards (`Origin`, `X-Forwarded-Host`/`X-Forwarded-Proto`, `Referer`) and is only ever
 * accepted when it appears in the `WEB_ORIGIN` allowlist — unlisted values are never reflected.
 */

function parseOrigin(value: string | null | undefined): string | null {
  if (!value) return null
  try {
    const origin = new URL(value).origin
    return origin === 'null' ? null : origin
  } catch {
    return null
  }
}

function normalizeAllowed(allowedOrigins: readonly string[] | undefined): string[] {
  return (allowedOrigins ?? [])
    .map((origin) => parseOrigin(origin))
    .filter((origin): origin is string => origin !== null)
}

function requestOrigin(request: Request): string | null {
  return parseOrigin(request.url)
}

function forwardedOrigin(request: Request): string | null {
  const host = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim()
  if (!host) return null
  const forwardedProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim()
  let fallbackProto = 'https'
  try {
    fallbackProto = new URL(request.url).protocol.replace(/:$/, '')
  } catch {
    // keep https
  }
  return parseOrigin(`${forwardedProto || fallbackProto}://${host}`)
}

/**
 * Public `apps/web` origin for this request: the first of `Origin`, forwarded host, `Referer`
 * or the request URL that is allowlisted; otherwise the first allowlisted origin.
 */
export function resolvePublicWebOrigin(
  request: Request,
  allowedOrigins: readonly string[] | undefined,
): string {
  const allowed = normalizeAllowed(allowedOrigins)
  const candidates = [
    parseOrigin(request.headers.get('origin')),
    forwardedOrigin(request),
    parseOrigin(request.headers.get('referer')),
    requestOrigin(request),
  ]
  for (const candidate of candidates) {
    if (candidate && allowed.includes(candidate)) return candidate
  }
  return allowed[0] ?? requestOrigin(request) ?? 'http://localhost'
}

/**
 * Origin check (scheme + host + port) for mutating auth requests.
 * Returns true when the request originates from an allowlisted web origin, or from the request's
 * own origin (direct calls to the API worker).
 */
export function isSameOriginRequest(request: Request, allowedOrigins?: readonly string[]): boolean {
  const own = requestOrigin(request)
  if (!own) return false
  const allowed = [own, ...normalizeAllowed(allowedOrigins)]

  const origin = request.headers.get('origin')
  if (origin) {
    const parsed = parseOrigin(origin)
    return parsed !== null && allowed.includes(parsed)
  }

  // Some same-origin clients omit Origin; accept Sec-Fetch-Site or a matching Referer.
  const fetchSite = request.headers.get('sec-fetch-site')
  if (fetchSite === 'same-origin' || fetchSite === 'none') {
    return true
  }

  const referer = parseOrigin(request.headers.get('referer'))
  return referer !== null && allowed.includes(referer)
}

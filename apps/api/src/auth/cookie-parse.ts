/**
 * Cookie names + `Cookie` header parsers (pure Web-standard helpers, `workerd`-safe).
 */

/** Prefer `__Host-` on HTTPS; fall back on local HTTP (prefix requires Secure). */
export const ACCESS_COOKIE_HOST = '__Host-babehwash_access'
export const ACCESS_COOKIE_LOCAL = 'babehwash_access'
export const REFRESH_COOKIE_HOST = '__Host-babehwash_refresh'
export const REFRESH_COOKIE_LOCAL = 'babehwash_refresh'
export const PKCE_COOKIE_HOST = '__Host-babehwash_oauth'
export const PKCE_COOKIE_LOCAL = 'babehwash_pkce'
export const ORG_COOKIE_NAME = 'babehwash_laundry_beta_org'
/** ADR 0002 bridge cookie; cleared on logout so upgrades do not leave a stale token. */
export const LEGACY_SESSION_COOKIE_NAME = 'babehwash_laundry_beta_session'

/** Refresh Max-Age far ahead; Auth controls revoke/timeout (Supabase guidance). */
export const REFRESH_COOKIE_MAX_AGE_SEC = 60 * 60 * 24 * 400
export const PKCE_COOKIE_MAX_AGE_SEC = 60 * 10

export type CookieSecurity = {
  secure: boolean
}

export function cookieSecurityFromRequest(request: Request): CookieSecurity {
  try {
    return { secure: new URL(request.url).protocol === 'https:' }
  } catch {
    return { secure: false }
  }
}

/** Cookie security from the public web origin (`https:` => `__Host-` cookies with `Secure`). */
export function cookieSecurityFromOrigin(origin: string): CookieSecurity {
  return { secure: origin.startsWith('https:') }
}

export function accessCookieName(secure: boolean) {
  return secure ? ACCESS_COOKIE_HOST : ACCESS_COOKIE_LOCAL
}

export function refreshCookieName(secure: boolean) {
  return secure ? REFRESH_COOKIE_HOST : REFRESH_COOKIE_LOCAL
}

export function pkceCookieName(secure: boolean) {
  return secure ? PKCE_COOKIE_HOST : PKCE_COOKIE_LOCAL
}

/** Parse a single cookie value from a raw Cookie header (tests / SSR fallback). */
export function parseNamedCookie(
  cookieHeader: string | null | undefined,
  name: string,
): string | undefined {
  if (!cookieHeader) return undefined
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
  return undefined
}

export function readAccessTokenFromHeader(
  cookieHeader: string | null | undefined,
): string | undefined {
  return (
    parseNamedCookie(cookieHeader, ACCESS_COOKIE_HOST) ??
    parseNamedCookie(cookieHeader, ACCESS_COOKIE_LOCAL)
  )
}

export function readRefreshTokenFromHeader(
  cookieHeader: string | null | undefined,
): string | undefined {
  return (
    parseNamedCookie(cookieHeader, REFRESH_COOKIE_HOST) ??
    parseNamedCookie(cookieHeader, REFRESH_COOKIE_LOCAL)
  )
}

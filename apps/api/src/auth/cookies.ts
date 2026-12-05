import type { PkceCookiePayload } from './pkce'
import { parsePkceCookiePayload, serializePkceCookiePayload } from './pkce'
import {
  ACCESS_COOKIE_HOST,
  ACCESS_COOKIE_LOCAL,
  LEGACY_SESSION_COOKIE_NAME,
  ORG_COOKIE_NAME,
  PKCE_COOKIE_HOST,
  PKCE_COOKIE_LOCAL,
  PKCE_COOKIE_MAX_AGE_SEC,
  REFRESH_COOKIE_HOST,
  REFRESH_COOKIE_LOCAL,
  REFRESH_COOKIE_MAX_AGE_SEC,
  accessCookieName,
  cookieSecurityFromOrigin,
  cookieSecurityFromRequest,
  parseNamedCookie,
  pkceCookieName,
  readAccessTokenFromHeader,
  readRefreshTokenFromHeader,
  refreshCookieName,
  type CookieSecurity,
} from './cookie-parse'

export type { CookieSecurity } from './cookie-parse'
export {
  ACCESS_COOKIE_HOST,
  ACCESS_COOKIE_LOCAL,
  REFRESH_COOKIE_HOST,
  REFRESH_COOKIE_LOCAL,
  PKCE_COOKIE_HOST,
  PKCE_COOKIE_LOCAL,
  ORG_COOKIE_NAME,
  LEGACY_SESSION_COOKIE_NAME,
  REFRESH_COOKIE_MAX_AGE_SEC,
  PKCE_COOKIE_MAX_AGE_SEC,
  cookieSecurityFromRequest,
  accessCookieName,
  refreshCookieName,
  pkceCookieName,
  parseNamedCookie,
  readAccessTokenFromHeader,
  readRefreshTokenFromHeader,
} from './cookie-parse'

/**
 * Per-request cookie state. `jar` collects serialized `Set-Cookie` values; the caller appends
 * every entry (never a joined string) to its own `Response` so multi-cookie responses survive.
 */
export type AuthCookieContext = {
  request: Request
  jar: string[]
  security: CookieSecurity
}

/**
 * @param webOrigin Public `apps/web` origin (see `resolvePublicWebOrigin`); decides `Secure` /
 *   `__Host-`. Falls back to the request URL protocol (direct/local calls and unit tests).
 */
export function createAuthCookieContext(request: Request, webOrigin?: string): AuthCookieContext {
  return {
    request,
    jar: [],
    security: webOrigin ? cookieSecurityFromOrigin(webOrigin) : cookieSecurityFromRequest(request),
  }
}

type CookieAttributes = {
  secure: boolean
  maxAge: number
}

function serializeCookie(name: string, value: string, attrs: CookieAttributes): string {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    `Max-Age=${Math.max(0, Math.floor(attrs.maxAge))}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
  ]
  if (attrs.secure) parts.push('Secure')
  return parts.join('; ')
}

function serializeDeletion(name: string, secure: boolean): string {
  const parts = [
    `${name}=`,
    'Max-Age=0',
    'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
  ]
  if (secure) parts.push('Secure')
  return parts.join('; ')
}

/** Append every collected `Set-Cookie` to `headers` (one header line per cookie). */
export function appendSetCookies(headers: Headers, jar: readonly string[]) {
  for (const cookie of jar) headers.append('Set-Cookie', cookie)
}

function cookieHeader(request: Request): string | null {
  return request.headers.get('cookie')
}

export function readAccessTokenCookie(request: Request): string | undefined {
  return readAccessTokenFromHeader(cookieHeader(request))
}

export function readRefreshTokenCookie(request: Request): string | undefined {
  return readRefreshTokenFromHeader(cookieHeader(request))
}

export function readOrgCookie(request: Request): string | undefined {
  return parseNamedCookie(cookieHeader(request), ORG_COOKIE_NAME)
}

export function readPkceCookie(request: Request): PkceCookiePayload | null {
  const header = cookieHeader(request)
  return parsePkceCookiePayload(
    parseNamedCookie(header, PKCE_COOKIE_HOST) ?? parseNamedCookie(header, PKCE_COOKIE_LOCAL),
  )
}

export function setAccessTokenCookie(ctx: AuthCookieContext, token: string, maxAgeSec: number) {
  const { secure } = ctx.security
  // Clear the other variant so local<->HTTPS switches do not leave stale cookies.
  // RFC 6265bis requires `__Host-*` deletions to always include `Secure`.
  ctx.jar.push(serializeDeletion(secure ? ACCESS_COOKIE_LOCAL : ACCESS_COOKIE_HOST, !secure))
  ctx.jar.push(serializeCookie(accessCookieName(secure), token, { secure, maxAge: maxAgeSec }))
}

export function setRefreshTokenCookie(ctx: AuthCookieContext, token: string) {
  const { secure } = ctx.security
  ctx.jar.push(serializeDeletion(secure ? REFRESH_COOKIE_LOCAL : REFRESH_COOKIE_HOST, !secure))
  ctx.jar.push(
    serializeCookie(refreshCookieName(secure), token, {
      secure,
      maxAge: REFRESH_COOKIE_MAX_AGE_SEC,
    }),
  )
}

export function setOrgCookie(ctx: AuthCookieContext, organizationId: string, maxAgeSec: number) {
  ctx.jar.push(
    serializeCookie(ORG_COOKIE_NAME, organizationId, {
      secure: ctx.security.secure,
      maxAge: maxAgeSec,
    }),
  )
}

export function setPkceCookie(ctx: AuthCookieContext, payload: PkceCookiePayload) {
  const { secure } = ctx.security
  ctx.jar.push(serializeDeletion(secure ? PKCE_COOKIE_LOCAL : PKCE_COOKIE_HOST, !secure))
  ctx.jar.push(
    serializeCookie(pkceCookieName(secure), serializePkceCookiePayload(payload), {
      secure,
      maxAge: PKCE_COOKIE_MAX_AGE_SEC,
    }),
  )
}

export function clearAuthCookies(ctx: AuthCookieContext) {
  // RFC 6265bis: `__Host-*` cookies must always set `Secure`, even on deletion.
  const names: Array<[string, boolean]> = [
    [ACCESS_COOKIE_HOST, true],
    [ACCESS_COOKIE_LOCAL, false],
    [REFRESH_COOKIE_HOST, true],
    [REFRESH_COOKIE_LOCAL, false],
    [PKCE_COOKIE_HOST, true],
    [PKCE_COOKIE_LOCAL, false],
    [ORG_COOKIE_NAME, true],
    [ORG_COOKIE_NAME, false],
    // ADR 0002 `babehwash_laundry_beta_session` / org bridge leftovers after BFF migration.
    [LEGACY_SESSION_COOKIE_NAME, true],
    [LEGACY_SESSION_COOKIE_NAME, false],
  ]
  for (const [name, secure] of names) ctx.jar.push(serializeDeletion(name, secure))
}

export function clearPkceCookie(ctx: AuthCookieContext) {
  ctx.jar.push(serializeDeletion(PKCE_COOKIE_HOST, true))
  ctx.jar.push(serializeDeletion(PKCE_COOKIE_LOCAL, false))
}

import {
  clearAuthCookies,
  cookieSecurityFromRequest,
  readAccessTokenCookie,
  readOrgCookie,
  readRefreshTokenCookie,
  setAccessTokenCookie,
  setOrgCookie,
  setRefreshTokenCookie,
  type CookieSecurity,
} from './cookies'
import { accessCookieMaxAgeSeconds, decodeAccessJwtClaims } from './jwt'
import type { AuthTokenSuccess } from './auth-rest'

export type PublicAuthSession = {
  authenticated: boolean
  email: string | null
  expiresAt: number | null
  organizationId: string | null
}

export function resolveExpiresAt(tokens: AuthTokenSuccess, nowSec = Math.floor(Date.now() / 1000)) {
  if (typeof tokens.expires_at === 'number' && Number.isFinite(tokens.expires_at)) {
    return Math.floor(tokens.expires_at)
  }
  const claims = decodeAccessJwtClaims(tokens.access_token)
  if (claims?.exp) return claims.exp
  if (typeof tokens.expires_in === 'number' && Number.isFinite(tokens.expires_in)) {
    return nowSec + Math.floor(tokens.expires_in)
  }
  return nowSec + 3600
}

export function applyTokenCookies(
  tokens: AuthTokenSuccess,
  request: Request,
  options?: { organizationId?: string | null },
) {
  const security = cookieSecurityFromRequest(request)
  const expiresAt = resolveExpiresAt(tokens)
  const accessMaxAge = accessCookieMaxAgeSeconds(expiresAt)
  setAccessTokenCookie(tokens.access_token, accessMaxAge, security)
  setRefreshTokenCookie(tokens.refresh_token, security)
  if (options?.organizationId) {
    setOrgCookie(options.organizationId, Math.max(accessMaxAge, 60 * 60 * 24 * 30), security)
  }
  return { security, expiresAt, accessMaxAge }
}

export function clearSessionCookies(request: Request): CookieSecurity {
  const security = cookieSecurityFromRequest(request)
  clearAuthCookies(security)
  return security
}

export function readPublicAuthSession(): PublicAuthSession {
  const accessToken = readAccessTokenCookie()
  const organizationId = readOrgCookie() ?? null
  if (!accessToken) {
    return {
      authenticated: false,
      email: null,
      expiresAt: null,
      organizationId,
    }
  }

  const claims = decodeAccessJwtClaims(accessToken)
  const nowSec = Math.floor(Date.now() / 1000)
  if (!claims?.exp || claims.exp <= nowSec) {
    // Access expired — still report authenticated if refresh exists (proxy wave refreshes).
    const hasRefresh = Boolean(readRefreshTokenCookie())
    return {
      authenticated: hasRefresh,
      email: claims?.email?.trim().toLowerCase() ?? null,
      expiresAt: claims?.exp ?? null,
      organizationId,
    }
  }

  return {
    authenticated: true,
    email: claims.email?.trim().toLowerCase() ?? null,
    expiresAt: claims.exp,
    organizationId,
  }
}

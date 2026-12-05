import type { AuthTokenSuccess } from './auth-rest'
import type { PublicAuthSession } from './contracts'
import {
  clearAuthCookies,
  readAccessTokenCookie,
  readOrgCookie,
  readRefreshTokenCookie,
  setAccessTokenCookie,
  setOrgCookie,
  setRefreshTokenCookie,
  type AuthCookieContext,
} from './cookies'
import { accessCookieMaxAgeSeconds, decodeAccessJwtClaims } from './access-claims'

export type { PublicAuthSession }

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
  ctx: AuthCookieContext,
  options?: { organizationId?: string | null },
) {
  const expiresAt = resolveExpiresAt(tokens)
  const accessMaxAge = accessCookieMaxAgeSeconds(expiresAt)
  setAccessTokenCookie(ctx, tokens.access_token, accessMaxAge)
  setRefreshTokenCookie(ctx, tokens.refresh_token)
  if (options?.organizationId) {
    setOrgCookie(ctx, options.organizationId, Math.max(accessMaxAge, 60 * 60 * 24 * 30))
  }
  return { security: ctx.security, expiresAt, accessMaxAge }
}

export function clearSessionCookies(ctx: AuthCookieContext) {
  clearAuthCookies(ctx)
  return ctx.security
}

export function readPublicAuthSession(request: Request): PublicAuthSession {
  const accessToken = readAccessTokenCookie(request)
  const organizationId = readOrgCookie(request) ?? null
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
    // Access expired — still report authenticated if refresh exists (API middleware refreshes).
    const hasRefresh = Boolean(readRefreshTokenCookie(request))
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

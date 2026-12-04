import { createAuthRestClient, type AuthTokenSuccess } from './auth-rest'
import {
  readAccessTokenCookie,
  readAccessTokenFromHeader,
  readRefreshTokenCookie,
  readRefreshTokenFromHeader,
} from './cookies'
import { getAuthServerEnv } from './env'
import { decodeAccessJwtClaims } from './jwt'
import { applyTokenCookies, clearSessionCookies } from './session'

/** Refresh when access JWT expires within this skew (clock skew + concurrent SSR). */
export const ACCESS_NEAR_EXPIRY_SKEW_SEC = 60

export type SerializedRefreshSuccess = {
  ok: true
  tokens: AuthTokenSuccess
  expiresAt: number
}

export type SerializedRefreshFailure = {
  ok: false
  status: number
  message: string
}

export type SerializedRefreshResult = SerializedRefreshSuccess | SerializedRefreshFailure

export type ResolveProxyAccessResult = {
  accessToken: string | null
  didRefresh: boolean
  refreshFailed: SerializedRefreshFailure | null
}

const inflightByRefreshToken = new Map<string, Promise<SerializedRefreshResult>>()

export function resetRefreshLockForTests() {
  inflightByRefreshToken.clear()
}

export function isAccessTokenNearExpiry(
  accessToken: string | null | undefined,
  nowSec = Math.floor(Date.now() / 1000),
  skewSec = ACCESS_NEAR_EXPIRY_SKEW_SEC,
): boolean {
  if (!accessToken) return true
  const claims = decodeAccessJwtClaims(accessToken)
  if (!claims?.exp || !Number.isFinite(claims.exp)) return true
  return claims.exp <= nowSec + skewSec
}

/**
 * Single-flight refresh keyed by the current refresh token value.
 * Concurrent callers with the same token await one Auth REST exchange (single-use safe).
 */
function readRefreshToken(request: Request, override?: string): string | undefined {
  if (override) return override
  return readRefreshTokenCookie() ?? readRefreshTokenFromHeader(request.headers.get('cookie'))
}

function readAccessToken(request: Request): string | null {
  return readAccessTokenCookie() ?? readAccessTokenFromHeader(request.headers.get('cookie')) ?? null
}

function safeClearSessionCookies(request: Request) {
  try {
    clearSessionCookies(request)
  } catch {
    // Outside TanStack Start ALS (unit tests) — response still 401.
  }
}

function safeApplyTokenCookies(tokens: AuthTokenSuccess, request: Request) {
  try {
    return applyTokenCookies(tokens, request)
  } catch {
    const claims = decodeAccessJwtClaims(tokens.access_token)
    const expiresAt =
      typeof tokens.expires_at === 'number' && Number.isFinite(tokens.expires_at)
        ? Math.floor(tokens.expires_at)
        : (claims?.exp ?? Math.floor(Date.now() / 1000) + (tokens.expires_in ?? 3600))
    return { expiresAt }
  }
}

export type RefreshSessionOptions = {
  refreshToken?: string
  /** Test seam: override Auth env lookup. */
  getEnv?: typeof getAuthServerEnv
  /** Test seam: override Auth REST client factory. */
  createClient?: typeof createAuthRestClient
}

export async function refreshSessionSerialized(
  request: Request,
  options?: RefreshSessionOptions,
): Promise<SerializedRefreshResult> {
  const refreshToken = readRefreshToken(request, options?.refreshToken)
  if (!refreshToken) {
    safeClearSessionCookies(request)
    return { ok: false, status: 401, message: 'No refresh session' }
  }

  const existing = inflightByRefreshToken.get(refreshToken)
  if (existing) return existing

  const getEnv = options?.getEnv ?? getAuthServerEnv
  const createClient = options?.createClient ?? createAuthRestClient

  const task = (async (): Promise<SerializedRefreshResult> => {
    const env = await getEnv()
    if (!env) {
      return { ok: false, status: 503, message: 'Authentication is not configured' }
    }

    const client = createClient(env)
    const result = await client.refreshGrant(refreshToken)
    if (!result.ok) {
      safeClearSessionCookies(request)
      return {
        ok: false,
        status: result.error.status === 429 ? 429 : 401,
        message: result.error.status === 429 ? result.error.message : 'Session expired',
      }
    }

    const { expiresAt } = safeApplyTokenCookies(result.data, request)
    return { ok: true, tokens: result.data, expiresAt }
  })()

  inflightByRefreshToken.set(refreshToken, task)
  try {
    return await task
  } finally {
    if (inflightByRefreshToken.get(refreshToken) === task) {
      inflightByRefreshToken.delete(refreshToken)
    }
  }
}

/**
 * Resolve a usable access JWT for the API proxy / SSR bootstrap.
 * Proactively refreshes when missing or near expiry (serialized).
 */
export async function resolveProxyAccessToken(request: Request): Promise<ResolveProxyAccessResult> {
  const accessToken = readAccessToken(request)
  const refreshToken = readRefreshToken(request)

  if (!isAccessTokenNearExpiry(accessToken)) {
    return { accessToken, didRefresh: false, refreshFailed: null }
  }

  if (!refreshToken) {
    // Still usable if present and not actually expired (near-expiry without refresh cookie).
    if (accessToken && !isAccessTokenNearExpiry(accessToken, Math.floor(Date.now() / 1000), 0)) {
      return { accessToken, didRefresh: false, refreshFailed: null }
    }
    return { accessToken: null, didRefresh: false, refreshFailed: null }
  }

  const refreshed = await refreshSessionSerialized(request, { refreshToken })
  if (!refreshed.ok) {
    return { accessToken: null, didRefresh: false, refreshFailed: refreshed }
  }

  return {
    accessToken: refreshed.tokens.access_token,
    didRefresh: true,
    refreshFailed: null,
  }
}

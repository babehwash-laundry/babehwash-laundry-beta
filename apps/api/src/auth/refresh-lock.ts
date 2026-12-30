import { createAuthRestClient, type AuthTokenSuccess } from './auth-rest'
import { readAccessTokenCookie, readRefreshTokenCookie, type AuthCookieContext } from './cookies'
import { getAuthRuntimeFlags, getAuthServerEnv, type AuthBindings, type AuthServerEnv } from './env'
import { getAuthMessages } from './messages'
import { accessCookieMaxAgeSeconds, decodeAccessJwtClaims } from './access-claims'
import { applyTokenCookies, clearSessionCookies } from './session'

export { accessCookieMaxAgeSeconds }

/** Refresh when access JWT expires within this skew (clock skew + concurrent SSR). */
export const ACCESS_NEAR_EXPIRY_SKEW_SEC = 60

/**
 * Short plain-data reuse cache window (ms), safely within Supabase Auth's 10s
 * refresh token reuse interval. Never stores Promises or I/O handles across requests.
 */
export const REFRESH_REUSE_CACHE_TTL_MS = 5_000
const MAX_RECENT_REFRESH_ENTRIES = 256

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

export type ResolveSessionAccessResult = {
  accessToken: string | null
  didRefresh: boolean
  refreshFailed: SerializedRefreshFailure | null
}

type CachedRefreshTokens = {
  accessToken: string
  refreshToken: string
  expiresAt: number
  cachedAtMs: number
}

const recentRefreshByTokenHash = new Map<string, CachedRefreshTokens>()

export function resetRefreshLockForTests() {
  recentRefreshByTokenHash.clear()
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

function readRefreshToken(ctx: AuthCookieContext, override?: string): string | undefined {
  return override || readRefreshTokenCookie(ctx.request)
}

function readAccessToken(ctx: AuthCookieContext): string | null {
  return readAccessTokenCookie(ctx.request) ?? null
}

async function hashRefreshToken(refreshToken: string): Promise<string> {
  const bytes = new TextEncoder().encode(refreshToken)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function readCachedRefresh(tokenHash: string, nowMs: number): CachedRefreshTokens | null {
  const entry = recentRefreshByTokenHash.get(tokenHash)
  if (!entry) return null
  if (nowMs - entry.cachedAtMs >= REFRESH_REUSE_CACHE_TTL_MS) {
    recentRefreshByTokenHash.delete(tokenHash)
    return null
  }
  return entry
}

function writeCachedRefresh(tokenHash: string, entry: CachedRefreshTokens, nowMs: number) {
  for (const [key, value] of recentRefreshByTokenHash.entries()) {
    if (nowMs - value.cachedAtMs >= REFRESH_REUSE_CACHE_TTL_MS) {
      recentRefreshByTokenHash.delete(key)
    }
  }
  if (recentRefreshByTokenHash.size >= MAX_RECENT_REFRESH_ENTRIES) {
    const oldestKey = recentRefreshByTokenHash.keys().next().value
    if (oldestKey) recentRefreshByTokenHash.delete(oldestKey)
  }
  recentRefreshByTokenHash.set(tokenHash, entry)
}

function toTokenSuccess(cached: CachedRefreshTokens): AuthTokenSuccess {
  const claims = decodeAccessJwtClaims(cached.accessToken)
  return {
    access_token: cached.accessToken,
    refresh_token: cached.refreshToken,
    expires_at: cached.expiresAt,
    ...(claims?.email ? { user: { email: claims.email } } : {}),
  }
}

function applyTokensForRequest(
  tokens: AuthTokenSuccess,
  ctx: AuthCookieContext,
  applyCookies?: typeof applyTokenCookies,
) {
  return (applyCookies ?? applyTokenCookies)(tokens, ctx)
}

export type RefreshSessionOptions = {
  refreshToken?: string
  /** Worker bindings (`SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `APP_LOCALE`, ...). */
  bindings?: AuthBindings
  /** Test seam: override Auth env lookup. */
  getEnv?: () => AuthServerEnv | null | Promise<AuthServerEnv | null>
  /** Test seam: override Auth REST client factory. */
  createClient?: typeof createAuthRestClient
  /** Test seam: observe/override response cookie application. */
  applyCookies?: typeof applyTokenCookies
  /** Test seam: deterministic clock in ms. */
  nowMs?: () => number
}

function tryReuseCachedRefresh(
  tokenHash: string,
  nowMs: number,
  ctx: AuthCookieContext,
  applyCookies?: typeof applyTokenCookies,
): SerializedRefreshSuccess | null {
  const cached = readCachedRefresh(tokenHash, nowMs)
  if (!cached) return null
  const tokens = toTokenSuccess(cached)
  const { expiresAt } = applyTokensForRequest(tokens, ctx, applyCookies)
  return { ok: true, tokens, expiresAt }
}

function handleRefreshGrantFailure(input: {
  errorStatus: number
  tokenHash: string
  now: () => number
  ctx: AuthCookieContext
  applyCookies?: typeof applyTokenCookies
  messages: ReturnType<typeof getAuthMessages>
}): SerializedRefreshResult {
  if (input.errorStatus !== 429) {
    const raceReused = tryReuseCachedRefresh(
      input.tokenHash,
      input.now(),
      input.ctx,
      input.applyCookies,
    )
    if (raceReused) return raceReused
    clearSessionCookies(input.ctx)
  }

  const isRateLimited = input.errorStatus === 429
  return {
    ok: false,
    status: isRateLimited ? 429 : 401,
    message: isRateLimited ? input.messages.auth.rateLimited : input.messages.api.unauthorized,
  }
}

/**
 * Cloudflare `workerd`-safe token refresh:
 * - Never shares in-flight `fetch()` Promises across `Request` contexts.
 * - Caches only plain `{ accessToken, refreshToken, expiresAt }` briefly by token hash.
 * - Always calls `applyTokenCookies` on the caller's own cookie context (`ctx.jar`).
 */
export async function refreshSessionSerialized(
  ctx: AuthCookieContext,
  options?: RefreshSessionOptions,
): Promise<SerializedRefreshResult> {
  const now = options?.nowMs ?? Date.now
  const flags = getAuthRuntimeFlags(options?.bindings)
  const fallbackMessages = getAuthMessages(flags.appLocale)

  const refreshToken = readRefreshToken(ctx, options?.refreshToken)
  if (!refreshToken) {
    clearSessionCookies(ctx)
    return { ok: false, status: 401, message: fallbackMessages.api.unauthorized }
  }

  const tokenHash = await hashRefreshToken(refreshToken)
  const reused = tryReuseCachedRefresh(tokenHash, now(), ctx, options?.applyCookies)
  if (reused) return reused

  const getEnv = options?.getEnv ?? (() => getAuthServerEnv(options?.bindings))
  const createClient = options?.createClient ?? createAuthRestClient

  const env = await getEnv()
  if (!env) {
    return { ok: false, status: 503, message: fallbackMessages.auth.config }
  }

  const messages = getAuthMessages(env.appLocale ?? flags.appLocale)
  const client = createClient(env)
  const result = await client.refreshGrant(refreshToken)

  if (!result.ok) {
    return handleRefreshGrantFailure({
      errorStatus: result.error.status,
      tokenHash,
      now,
      ctx,
      applyCookies: options?.applyCookies,
      messages,
    })
  }

  const { expiresAt } = applyTokensForRequest(result.data, ctx, options?.applyCookies)
  writeCachedRefresh(
    tokenHash,
    {
      accessToken: result.data.access_token,
      refreshToken: result.data.refresh_token,
      expiresAt,
      cachedAtMs: now(),
    },
    now(),
  )

  return { ok: true, tokens: result.data, expiresAt }
}

/**
 * Resolve a usable access JWT from the HttpOnly cookies.
 * Proactively refreshes (serialized) when missing or near expiry; new `Set-Cookie` values land
 * in `ctx.jar`.
 */
export async function resolveSessionAccessToken(
  ctx: AuthCookieContext,
  options?: RefreshSessionOptions,
): Promise<ResolveSessionAccessResult> {
  const accessToken = readAccessToken(ctx)
  const refreshToken = readRefreshToken(ctx, options?.refreshToken)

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

  const refreshed = await refreshSessionSerialized(ctx, { ...options, refreshToken })
  if (!refreshed.ok) {
    return { accessToken: null, didRefresh: false, refreshFailed: refreshed }
  }

  return {
    accessToken: refreshed.tokens.access_token,
    didRefresh: true,
    refreshFailed: null,
  }
}

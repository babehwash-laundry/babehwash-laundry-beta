import {
  BearerAuthorizationDTOSchema,
  type MeResponseDTO,
  type RoleDTO,
} from '@babehwash-laundry-beta/shared/auth'
import type { Context, MiddlewareHandler } from 'hono'
import { isAuthRoutePath } from '../auth/contracts'
import {
  createAuthCookieContext,
  readAccessTokenCookie,
  readRefreshTokenCookie,
} from '../auth/cookies'
import { resolvePublicWebOrigin } from '../auth/csrf'
import { resolveAllowedWebOrigins } from '../auth/env'
import {
  clearPrincipalCache,
  createDatabasePrincipalLookup,
  createSupabaseAccessTokenVerifier,
  derivePrincipalCacheScope,
  readPrincipalCache,
  resolveJwksUrl,
  resolveJwtIssuer,
  type PrincipalCacheOptions,
  type PrincipalLookup,
} from '../auth/jwt'
import { resolveSessionAccessToken } from '../auth/refresh-lock'
import { AUTH_NO_STORE_HEADERS } from '../auth/responses'
import { createDatabase } from '../db/client'
import type { ApiEnv } from '../env'
import { errorBody, formatZodError } from '../http/errors'

/**
 * Titik pasang verifikasi JWT. Bila custom verifier disediakan di `createApp`,
 * fungsi tersebut dipakai; jika tidak, verifier JWT Supabase (ES256 JWKS) akan
 * dibuat dari environment worker saat `SUPABASE_URL` dan DB tersedia.
 */
export type VerifyAccessToken = (token: string) => Promise<MeResponseDTO | null>

export const unverifiedAccessToken: VerifyAccessToken = async () => null

const readOnlyMethods = new Set(['GET', 'HEAD', 'OPTIONS'])

export function isReadOnlyMethod(method: string) {
  return readOnlyMethods.has(method.toUpperCase())
}

export function resolveDatabaseUrl(env?: ApiEnv['Bindings']) {
  return env?.HYPERDRIVE?.connectionString?.trim() || env?.DATABASE_URL?.trim() || undefined
}

export function createEnvironmentAccessTokenVerifier(
  c: Context<ApiEnv>,
  options?: { lookupPrincipal?: PrincipalLookup },
): VerifyAccessToken {
  const jwksUrl = resolveJwksUrl(c.env?.SUPABASE_URL)
  if (!jwksUrl) return unverifiedAccessToken

  const databaseUrl = resolveDatabaseUrl(c.env)
  if (!databaseUrl && !options?.lookupPrincipal) {
    return unverifiedAccessToken
  }

  const cacheOptions: PrincipalCacheOptions = {
    cacheScope: derivePrincipalCacheScope({ jwksUrl, databaseUrl }),
    bypassCache: c.req.path === '/me' || c.req.path === '/finance/me',
  }

  const lookupPrincipal =
    options?.lookupPrincipal ??
    (async (input) => {
      const cached = readPrincipalCache(input.userId, cacheOptions)
      if (cached) return cached
      const database = c.get('getDatabase')?.()
      if (!database) return null
      return createDatabasePrincipalLookup(database.db, cacheOptions)(input)
    })

  return createSupabaseAccessTokenVerifier({
    jwksUrl,
    databaseUrl,
    audience: c.env?.SUPABASE_JWT_AUD,
    issuer: resolveJwtIssuer({
      supabaseUrl: c.env?.SUPABASE_URL,
      jwtIssuer: c.env?.SUPABASE_JWT_ISSUER,
    }),
    lookupPrincipal,
  })
}

/**
 * Cookie fallback for callers that reach the API through the `apps/web` same-origin proxy without
 * an explicit `Authorization` header (ADR 0010). Reads the HttpOnly access/refresh cookies, runs
 * the serialized auto-refresh when the access token is missing or near expiry, and returns the
 * bearer token plus any new `Set-Cookie` values to attach to the response.
 */
async function resolveCookieBearer(
  c: Context<ApiEnv>,
): Promise<{ bearer: string | null; setCookies: string[] }> {
  const request = c.req.raw
  if (!readAccessTokenCookie(request) && !readRefreshTokenCookie(request)) {
    return { bearer: null, setCookies: [] }
  }

  const webOrigin = resolvePublicWebOrigin(request, resolveAllowedWebOrigins(c.env?.WEB_ORIGIN))
  const ctx = createAuthCookieContext(request, webOrigin)
  const resolved = await resolveSessionAccessToken(ctx, { bindings: c.env })
  return {
    bearer: resolved.accessToken ? `Bearer ${resolved.accessToken}` : null,
    setCookies: ctx.jar,
  }
}

export function captureAuthorization(
  verifyAccessToken?: VerifyAccessToken,
  options?: { lookupPrincipal?: PrincipalLookup },
): MiddlewareHandler<ApiEnv> {
  return async (c, next) => {
    let authorization = c.req.header('Authorization') ?? null
    let setCookies: string[] = []

    // Explicit Bearer wins. `/auth/*` handlers manage their own cookies and refresh.
    if (!authorization && c.req.method !== 'OPTIONS' && !isAuthRoutePath(c.req.path)) {
      const fromCookies = await resolveCookieBearer(c)
      setCookies = fromCookies.setCookies
      if (fromCookies.bearer) {
        authorization = fromCookies.bearer
        // Downstream resource handlers read `Authorization` from the request.
        const headers = new Headers(c.req.raw.headers)
        headers.set('Authorization', authorization)
        c.req.raw = new Request(c.req.raw, { headers })
      }
    }

    c.set('authorization', authorization)
    c.set(
      'verifyAccessToken',
      verifyAccessToken ?? createEnvironmentAccessTokenVerifier(c, options),
    )
    await next()

    if (setCookies.length > 0) {
      for (const cookie of setCookies) c.header('Set-Cookie', cookie, { append: true })
      c.header('Cache-Control', AUTH_NO_STORE_HEADERS['Cache-Control'])
      c.header('Pragma', AUTH_NO_STORE_HEADERS.Pragma)
    }
  }
}

export function requirePrincipal(): MiddlewareHandler<ApiEnv> {
  return async (c, next) => {
    const header = c.req.header('Authorization') ?? c.get('authorization')
    if (!header) {
      return c.json(errorBody('unauthorized', 'Header Authorization wajib'), 401)
    }

    const parsed = BearerAuthorizationDTOSchema.safeParse(header)
    if (!parsed.success) {
      return c.json(errorBody('unauthorized', formatZodError(parsed.error)), 401)
    }

    const token = parsed.data.replace(/^Bearer\s+/, '')
    const principal = await c.get('verifyAccessToken')(token)
    if (!principal) {
      return c.json(errorBody('unauthorized', 'Token tidak sah'), 401)
    }

    c.set('principal', principal)
    await next()
  }
}

export function requireOrganizationMember(): MiddlewareHandler<ApiEnv> {
  return async (c, next) => {
    const principal = c.get('principal')
    if (!principal) {
      return c.json(errorBody('unauthorized', 'Token tidak sah'), 401)
    }

    const organizationId = c.req.param('organizationId')
    const membership = principal.memberships.find(
      (membershipEntry) => membershipEntry.organizationId === organizationId,
    )
    if (!membership) {
      return c.json(errorBody('forbidden', 'Anda tidak memiliki akses ke organisasi ini'), 403)
    }

    c.set('organizationRole', membership.role)
    await next()
  }
}

export function requireOrganizationRole(
  allowedRoles: readonly RoleDTO[],
  options?: {
    readOnlyAllowed?: boolean
    forbiddenMessage?: string
  },
): MiddlewareHandler<ApiEnv> {
  return async (c, next) => {
    if (options?.readOnlyAllowed && isReadOnlyMethod(c.req.method)) {
      await next()
      return
    }

    const role = c.get('organizationRole')
    if (!role || !allowedRoles.includes(role)) {
      return c.json(
        errorBody(
          'forbidden',
          options?.forbiddenMessage ?? 'Anda tidak memiliki izin untuk aksi ini',
        ),
        403,
      )
    }

    await next()
  }
}

export function requireWritableMember(): MiddlewareHandler<ApiEnv> {
  return requireOrganizationRole(['owner', 'admin'], {
    readOnlyAllowed: true,
    forbiddenMessage: 'Peran viewer hanya dapat melihat data',
  })
}

export function requireOwnerWrite(): MiddlewareHandler<ApiEnv> {
  return requireOrganizationRole(['owner'], {
    readOnlyAllowed: true,
    forbiddenMessage: 'Hanya owner yang dapat mengubah modal pemilik',
  })
}

export { clearPrincipalCache, createDatabase, createDatabasePrincipalLookup }

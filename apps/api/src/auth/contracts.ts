import { z } from 'zod/v4-mini'

export const AUTH_ROUTE_PREFIX = '/auth'
export const WEB_AUTH_ROUTE_PREFIX = '/api/auth'

export const AUTH_ROUTE_SEGMENTS = {
  login: '/login',
  signup: '/signup',
  logout: '/logout',
  refresh: '/refresh',
  session: '/session',
  forgotPassword: '/forgot-password',
  resetPassword: '/reset-password',
  user: '/user',
  oauthGoogleStart: '/oauth/google/start',
  callback: '/callback',
} as const

export type AuthRouteKey = keyof typeof AUTH_ROUTE_SEGMENTS

function buildAuthPaths<P extends string>(prefix: P) {
  return {
    login: `${prefix}${AUTH_ROUTE_SEGMENTS.login}`,
    signup: `${prefix}${AUTH_ROUTE_SEGMENTS.signup}`,
    logout: `${prefix}${AUTH_ROUTE_SEGMENTS.logout}`,
    refresh: `${prefix}${AUTH_ROUTE_SEGMENTS.refresh}`,
    session: `${prefix}${AUTH_ROUTE_SEGMENTS.session}`,
    forgotPassword: `${prefix}${AUTH_ROUTE_SEGMENTS.forgotPassword}`,
    resetPassword: `${prefix}${AUTH_ROUTE_SEGMENTS.resetPassword}`,
    user: `${prefix}${AUTH_ROUTE_SEGMENTS.user}`,
    oauthGoogleStart: `${prefix}${AUTH_ROUTE_SEGMENTS.oauthGoogleStart}`,
    callback: `${prefix}${AUTH_ROUTE_SEGMENTS.callback}`,
  } as const
}

/** API worker auth route paths (`/auth/*`), mounted by `apps/api`. */
export const authApiPaths = buildAuthPaths(AUTH_ROUTE_PREFIX)

/** Browser same-origin BFF route paths (`/api/auth/*`), proxied by `apps/web` to `apps/api`. */
export const webAuthPaths = buildAuthPaths(WEB_AUTH_ROUTE_PREFIX)

/** True when a pathname targets either `/api/auth/*` (web) or `/auth/*` (api). */
export function isAuthRoutePath(pathname: string): boolean {
  return (
    pathname === AUTH_ROUTE_PREFIX ||
    pathname.startsWith(`${AUTH_ROUTE_PREFIX}/`) ||
    pathname === WEB_AUTH_ROUTE_PREFIX ||
    pathname.startsWith(`${WEB_AUTH_ROUTE_PREFIX}/`)
  )
}

export const AUTH_ERROR_CODE_LIST = [
  'rate_limited',
  'config',
  'pkce_missing',
  'oauth_failed',
  'otp_expired',
  'invalid_credentials',
  'validation_failed',
  'csrf_forbidden',
  'session_expired',
] as const

export type AuthErrorCode = (typeof AUTH_ERROR_CODE_LIST)[number]

export const AuthErrorCodeSchema = Object.assign(
  z.union([
    z.literal('rate_limited'),
    z.literal('config'),
    z.literal('pkce_missing'),
    z.literal('oauth_failed'),
    z.literal('otp_expired'),
    z.literal('invalid_credentials'),
    z.literal('validation_failed'),
    z.literal('csrf_forbidden'),
    z.literal('session_expired'),
  ]),
  { options: AUTH_ERROR_CODE_LIST },
)

/** Non-secret session payload returned by `/auth/session`. */
export const PublicAuthSessionSchema = z.object({
  authenticated: z.boolean(),
  email: z.nullable(z.string()),
  expiresAt: z.nullable(z.number()),
  organizationId: z.nullable(z.string()),
  requiresConfirmation: z.optional(z.boolean()),
  oauthGoogleEnabled: z.optional(z.boolean()),
})

export type PublicAuthSession = z.infer<typeof PublicAuthSessionSchema>

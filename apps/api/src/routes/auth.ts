import { Hono } from 'hono'
import { AUTH_ROUTE_SEGMENTS } from '../auth/contracts'
import {
  handleAuthCallback,
  handleAuthForgotPassword,
  handleAuthLogin,
  handleAuthLogout,
  handleAuthRefresh,
  handleAuthResetPassword,
  handleAuthSession,
  handleAuthSignup,
  handleAuthUserPatch,
  handleGoogleOAuthStart,
  type AuthHandlerInput,
} from '../auth/handlers'
import type { ApiEnv } from '../env'

/**
 * API-owned Auth BFF (ADR 0010), mounted at `/auth`. The browser reaches these routes through the
 * `apps/web` same-origin `/api/auth/*` proxy, which forwards `Cookie` and copies every
 * `Set-Cookie`. Handlers return fully formed `Response`s (cookies appended per header line).
 */
export const authRoutes = new Hono<ApiEnv>()

const input = (c: { req: { raw: Request }; env: ApiEnv['Bindings'] }): AuthHandlerInput => ({
  request: c.req.raw,
  bindings: c.env,
})

authRoutes.post(AUTH_ROUTE_SEGMENTS.login, (c) => handleAuthLogin(input(c)))
authRoutes.post(AUTH_ROUTE_SEGMENTS.signup, (c) => handleAuthSignup(input(c)))
authRoutes.post(AUTH_ROUTE_SEGMENTS.logout, (c) => handleAuthLogout(input(c)))
authRoutes.post(AUTH_ROUTE_SEGMENTS.refresh, (c) => handleAuthRefresh(input(c)))
authRoutes.get(AUTH_ROUTE_SEGMENTS.session, (c) => handleAuthSession(input(c)))
authRoutes.post(AUTH_ROUTE_SEGMENTS.forgotPassword, (c) => handleAuthForgotPassword(input(c)))
authRoutes.post(AUTH_ROUTE_SEGMENTS.resetPassword, (c) => handleAuthResetPassword(input(c)))
authRoutes.patch(AUTH_ROUTE_SEGMENTS.user, (c) => handleAuthUserPatch(input(c)))
authRoutes.get(AUTH_ROUTE_SEGMENTS.oauthGoogleStart, (c) => handleGoogleOAuthStart(input(c)))
authRoutes.get(AUTH_ROUTE_SEGMENTS.callback, (c) => handleAuthCallback(input(c)))

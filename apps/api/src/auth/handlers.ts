import { z } from 'zod/v4-mini'
import { createAuthRestClient, type AuthTokenSuccess } from './auth-rest'
import { webAuthPaths } from './contracts'
import {
  clearPkceCookie,
  createAuthCookieContext,
  readAccessTokenCookie,
  readOrgCookie,
  readPkceCookie,
  setPkceCookie,
  type AuthCookieContext,
} from './cookies'
import { isSameOriginRequest, resolvePublicWebOrigin } from './csrf'
import {
  getAuthRuntimeFlags,
  getAuthServerEnv,
  resolveAllowedWebOrigins,
  type AuthBindings,
  type AuthRuntimeFlags,
  type AuthServerEnv,
} from './env'
import { getAuthMessages, type AuthMessages } from './messages'
import { buildOAuthAuthorizeUrl } from './oauth'
import { createPkcePair, randomUrlSafeString, safeAppRedirectPath } from './pkce'
import { clientIpFromRequest, consumeRateLimit } from './rate-limit'
import { refreshSessionSerialized, resolveSessionAccessToken } from './refresh-lock'
import {
  errorNoStore,
  jsonNoStore,
  noContentNoStore,
  rateLimitedNoStore,
  redirectNoStore,
} from './responses'
import { applyTokenCookies, clearSessionCookies, readPublicAuthSession } from './session'

const emailSchema = z.string().check(z.trim(), z.email())
const passwordSchema = z.string().check(z.minLength(8), z.maxLength(128))

const loginBodySchema = z.object({
  email: emailSchema,
  password: passwordSchema,
})

const signupBodySchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  redirectTo: z.optional(z.string()),
})

const forgotBodySchema = z.object({
  email: emailSchema,
  redirectTo: z.optional(z.string()),
})

const resetBodySchema = z.object({
  password: passwordSchema,
})

const userPatchSchema = z.object({
  email: z.optional(emailSchema),
  password: z.optional(passwordSchema),
})

/** Input shared by every auth handler: the Web `Request` plus the worker bindings. */
export type AuthHandlerInput = {
  request: Request
  bindings?: AuthBindings | undefined
}

type AuthRequestState = {
  request: Request
  bindings: AuthBindings | undefined
  allowedOrigins: string[]
  /** Public `apps/web` origin, used for `redirectTo` and cookie security. */
  webOrigin: string
  ctx: AuthCookieContext
  flags: AuthRuntimeFlags
  env: AuthServerEnv | null
  messages: AuthMessages
}

function prepare(input: AuthHandlerInput): AuthRequestState {
  const allowedOrigins = resolveAllowedWebOrigins(input.bindings?.WEB_ORIGIN)
  const webOrigin = resolvePublicWebOrigin(input.request, allowedOrigins)
  const flags = getAuthRuntimeFlags(input.bindings)
  const env = getAuthServerEnv(input.bindings)
  return {
    request: input.request,
    bindings: input.bindings,
    allowedOrigins,
    webOrigin,
    ctx: createAuthCookieContext(input.request, webOrigin),
    flags,
    env,
    messages: getAuthMessages(env?.appLocale ?? flags.appLocale),
  }
}

async function readJsonBody(request: Request): Promise<unknown | null> {
  try {
    return await request.json()
  } catch {
    return null
  }
}

function csrfRejected(messages: AuthMessages): Response {
  return errorNoStore(messages.api.forbidden, 403, 'csrf_forbidden')
}

function rateLimited(retryAfterSec: number, messages: AuthMessages): Response {
  return rateLimitedNoStore(messages.auth.rateLimited, retryAfterSec)
}

function configMissing(messages: AuthMessages): Response {
  return errorNoStore(messages.auth.config, 503, 'config')
}

function validationFailed(messages: AuthMessages): Response {
  return errorNoStore(messages.auth.validation, 400, 'validation_failed')
}

function acceptsJson(request: Request): boolean {
  const accept = request.headers.get('accept')
  return Boolean(accept && accept.toLowerCase().includes('application/json'))
}

function assertMutatingGuards(state: AuthRequestState, rateLimitBucket?: string): Response | null {
  if (!isSameOriginRequest(state.request, state.allowedOrigins)) {
    return csrfRejected(state.messages)
  }
  if (rateLimitBucket) {
    const ip = clientIpFromRequest(state.request)
    const result = consumeRateLimit(`${rateLimitBucket}:${ip}`)
    if (!result.allowed) return rateLimited(result.retryAfterSec, state.messages)
  }
  return null
}

function mapAuthFailureStatus(status: number): number {
  if (status === 0) return 502
  if (status === 429) return 429
  if (status >= 400 && status < 500) return status
  return 502
}

function authFailureResponse(state: AuthRequestState, upstreamStatus: number, message: string) {
  const status = mapAuthFailureStatus(upstreamStatus)
  if (status === 429) return rateLimitedNoStore(state.messages.auth.rateLimited)
  return errorNoStore(message || state.messages.auth.validation, status)
}

function webCallbackUrl(state: AuthRequestState): string {
  return `${state.webOrigin}${webAuthPaths.callback}`
}

function isTokenPayload(data: unknown): data is AuthTokenSuccess {
  if (!data || typeof data !== 'object') return false
  const record = data as Record<string, unknown>
  return (
    typeof record.access_token === 'string' &&
    typeof record.refresh_token === 'string' &&
    record.access_token.length > 0 &&
    record.refresh_token.length > 0
  )
}

export async function handleAuthLogin(input: AuthHandlerInput): Promise<Response> {
  const state = prepare(input)
  const guard = assertMutatingGuards(state, 'login')
  if (guard) return guard

  if (!state.env) return configMissing(state.messages)
  const { messages } = state

  const parsed = loginBodySchema.safeParse(await readJsonBody(state.request))
  if (!parsed.success) return validationFailed(messages)

  const client = createAuthRestClient(state.env)
  const email = parsed.data.email.trim().toLowerCase()
  const result = await client.passwordGrant(email, parsed.data.password)
  if (!result.ok) {
    const status =
      result.error.status === 400 || result.error.status === 401
        ? 401
        : mapAuthFailureStatus(result.error.status)
    if (status === 401) return errorNoStore(messages.auth.credentials, 401, 'invalid_credentials')
    if (status === 429) return rateLimitedNoStore(messages.auth.rateLimited)
    return errorNoStore(result.error.message, status)
  }

  const { expiresAt } = applyTokenCookies(result.data, state.ctx)
  return jsonNoStore(
    {
      authenticated: true,
      email: result.data.user?.email?.trim().toLowerCase() ?? email,
      expiresAt,
      organizationId: null,
    },
    200,
    undefined,
    state.ctx.jar,
  )
}

export async function handleAuthSignup(input: AuthHandlerInput): Promise<Response> {
  const state = prepare(input)
  const guard = assertMutatingGuards(state, 'signup')
  if (guard) return guard

  if (!state.env) return configMissing(state.messages)
  const { messages, ctx } = state

  const parsed = signupBodySchema.safeParse(await readJsonBody(state.request))
  if (!parsed.success) return validationFailed(messages)

  const email = parsed.data.email.trim().toLowerCase()
  const redirectPath = safeAppRedirectPath(parsed.data.redirectTo, '/login')
  const pkce = await createPkcePair()
  const pkceState = randomUrlSafeString(16)

  const client = createAuthRestClient(state.env)
  const result = await client.signup({
    email,
    password: parsed.data.password,
    emailRedirectTo: webCallbackUrl(state),
    codeChallenge: pkce.challenge,
    codeChallengeMethod: 's256',
  })

  if (!result.ok) {
    return authFailureResponse(state, result.error.status, result.error.message)
  }

  if (isTokenPayload(result.data)) {
    const { expiresAt } = applyTokenCookies(result.data, ctx)
    return jsonNoStore(
      {
        authenticated: true,
        requiresConfirmation: false,
        email: result.data.user?.email?.trim().toLowerCase() ?? email,
        expiresAt,
        organizationId: null,
      },
      200,
      undefined,
      ctx.jar,
    )
  }

  // Email confirmation pending: keep the PKCE verifier for the `/auth/callback` exchange.
  setPkceCookie(ctx, {
    state: pkceState,
    verifier: pkce.verifier,
    redirect: redirectPath,
    flow: 'email',
  })
  return jsonNoStore(
    {
      authenticated: false,
      requiresConfirmation: true,
      email,
      expiresAt: null,
      organizationId: null,
    },
    200,
    undefined,
    ctx.jar,
  )
}

export async function handleAuthLogout(input: AuthHandlerInput): Promise<Response> {
  const state = prepare(input)
  const guard = assertMutatingGuards(state)
  if (guard) return guard

  const accessToken = readAccessTokenCookie(state.request)
  if (state.env && accessToken) {
    const client = createAuthRestClient(state.env)
    await client.logout(accessToken, 'global')
  }

  clearSessionCookies(state.ctx)
  return noContentNoStore(undefined, state.ctx.jar)
}

export async function handleAuthRefresh(input: AuthHandlerInput): Promise<Response> {
  const state = prepare(input)
  const guard = assertMutatingGuards(state)
  if (guard) return guard

  const result = await refreshSessionSerialized(state.ctx, { bindings: state.bindings })
  if (!result.ok) {
    if (result.status === 503) return configMissing(state.messages)
    return errorNoStore(
      result.message,
      result.status,
      result.status === 429 ? 'rate_limited' : 'session_expired',
      { authenticated: false, jar: state.ctx.jar },
    )
  }

  return jsonNoStore(
    {
      authenticated: true,
      email: result.tokens.user?.email?.trim().toLowerCase() ?? null,
      expiresAt: result.expiresAt,
      organizationId: readOrgCookie(state.request) ?? null,
    },
    200,
    undefined,
    state.ctx.jar,
  )
}

export async function handleAuthSession(input: AuthHandlerInput): Promise<Response> {
  const flags = getAuthRuntimeFlags(input.bindings)
  return jsonNoStore({
    ...readPublicAuthSession(input.request),
    oauthGoogleEnabled: flags.oauthGoogleEnabled,
  })
}

export async function handleAuthForgotPassword(input: AuthHandlerInput): Promise<Response> {
  const state = prepare(input)
  const guard = assertMutatingGuards(state, 'recover')
  if (guard) return guard

  if (!state.env) return configMissing(state.messages)
  const { messages, ctx } = state

  const parsed = forgotBodySchema.safeParse(await readJsonBody(state.request))
  if (!parsed.success) return validationFailed(messages)

  const email = parsed.data.email.trim().toLowerCase()
  const redirectPath = safeAppRedirectPath(parsed.data.redirectTo, '/reset-password')
  const pkce = await createPkcePair()
  const pkceState = randomUrlSafeString(16)

  const client = createAuthRestClient(state.env)
  // Anti-enumeration for unknown emails, while still surfacing Supabase 429 rate limits.
  const result = await client.recover({
    email,
    redirectTo: webCallbackUrl(state),
    codeChallenge: pkce.challenge,
    codeChallengeMethod: 's256',
  })

  if (
    !result.ok &&
    (result.error.status === 429 ||
      result.error.code === 'over_email_send_rate_limit' ||
      result.error.code === 'over_request_rate_limit')
  ) {
    return rateLimitedNoStore(messages.auth.rateLimited)
  }

  setPkceCookie(ctx, {
    state: pkceState,
    verifier: pkce.verifier,
    redirect: redirectPath,
    flow: 'email',
  })
  return jsonNoStore({ ok: true }, 200, undefined, ctx.jar)
}

/** Resolve the caller's access JWT from cookies (refreshing when needed) for `/auth/user` style calls. */
async function requireAccessToken(
  state: AuthRequestState,
): Promise<{ token: string } | { response: Response }> {
  const resolved = await resolveSessionAccessToken(state.ctx, { bindings: state.bindings })
  if (resolved.accessToken) return { token: resolved.accessToken }
  const failed = resolved.refreshFailed
  return {
    response: errorNoStore(
      failed?.message ?? state.messages.api.unauthorized,
      failed?.status ?? 401,
      failed?.status === 429 ? 'rate_limited' : 'session_expired',
      { jar: state.ctx.jar },
    ),
  }
}

export async function handleAuthResetPassword(input: AuthHandlerInput): Promise<Response> {
  const state = prepare(input)
  const guard = assertMutatingGuards(state)
  if (guard) return guard

  if (!state.env) return configMissing(state.messages)
  const { messages } = state

  const access = await requireAccessToken(state)
  if ('response' in access) return access.response

  const parsed = resetBodySchema.safeParse(await readJsonBody(state.request))
  if (!parsed.success) return validationFailed(messages)

  const client = createAuthRestClient(state.env)
  const result = await client.updateUser(access.token, { password: parsed.data.password })
  if (!result.ok) {
    return authFailureResponse(state, result.error.status, result.error.message)
  }

  return jsonNoStore({ ok: true }, 200, undefined, state.ctx.jar)
}

export async function handleAuthUserPatch(input: AuthHandlerInput): Promise<Response> {
  const state = prepare(input)
  const guard = assertMutatingGuards(state)
  if (guard) return guard

  if (!state.env) return configMissing(state.messages)
  const { messages } = state

  const access = await requireAccessToken(state)
  if ('response' in access) return access.response

  const parsed = userPatchSchema.safeParse(await readJsonBody(state.request))
  if (!parsed.success) return validationFailed(messages)

  const patch: { email?: string; password?: string } = {}
  if (parsed.data.email) patch.email = parsed.data.email.trim().toLowerCase()
  if (parsed.data.password) patch.password = parsed.data.password
  if (!patch.email && !patch.password) return validationFailed(messages)

  const client = createAuthRestClient(state.env)
  const result = await client.updateUser(access.token, patch)
  if (!result.ok) {
    return authFailureResponse(state, result.error.status, result.error.message)
  }

  const updatedEmail = result.data.email?.trim().toLowerCase() ?? null
  const pendingEmail = result.data.new_email?.trim().toLowerCase() ?? null
  const requiresConfirmation = Boolean(
    pendingEmail || (patch.email && updatedEmail && updatedEmail !== patch.email),
  )

  return jsonNoStore(
    {
      ok: true,
      email: updatedEmail,
      requiresConfirmation,
    },
    200,
    undefined,
    state.ctx.jar,
  )
}

/**
 * Google OAuth start: store PKCE + state in a short-lived HttpOnly cookie, then redirect
 * the browser to Supabase `/auth/v1/authorize` (which forwards to Google).
 */
export async function handleGoogleOAuthStart(input: AuthHandlerInput): Promise<Response> {
  const state = prepare(input)
  const { request, ctx, messages } = state
  const wantsJson = acceptsJson(request)

  const ip = clientIpFromRequest(request)
  const limited = consumeRateLimit(`oauth-google:${ip}`)
  if (!limited.allowed) {
    return wantsJson
      ? rateLimited(limited.retryAfterSec, messages)
      : redirectNoStore('/login?error=rate_limited')
  }

  const googleEnabled = state.env?.oauthGoogleEnabled ?? state.flags.oauthGoogleEnabled
  if (!state.env || !googleEnabled) {
    return wantsJson ? configMissing(messages) : redirectNoStore('/login?error=config')
  }

  const url = new URL(request.url)
  const redirectPath = safeAppRedirectPath(url.searchParams.get('redirect'), '/')
  const pkce = await createPkcePair()
  const pkceState = randomUrlSafeString(16)

  setPkceCookie(ctx, {
    state: pkceState,
    verifier: pkce.verifier,
    redirect: redirectPath,
    flow: 'oauth',
  })

  const authorizeUrl = buildOAuthAuthorizeUrl({
    supabaseUrl: state.env.supabaseUrl,
    provider: 'google',
    redirectTo: webCallbackUrl(state),
    codeChallenge: pkce.challenge,
    codeChallengeMethod: 's256',
    state: pkceState,
  })

  return redirectNoStore(authorizeUrl, 302, ctx.jar)
}

function classifyCallbackQueryError(
  errorCode: string | null,
  errorDescription: string,
): 'otp_expired' | 'rate_limited' | 'oauth_failed' {
  if (errorCode === 'otp_expired' || /otp_expired|expired/i.test(errorDescription)) {
    return 'otp_expired'
  }
  if (errorCode === 'over_request_rate_limit' || /rate.?limit/i.test(errorDescription)) {
    return 'rate_limited'
  }
  return 'oauth_failed'
}

function isValidCallbackState(
  pkce: NonNullable<ReturnType<typeof readPkceCookie>>,
  queryState: string | null,
): boolean {
  const requiresState = pkce.flow !== 'email'
  if (requiresState && (!queryState || !pkce.state || queryState !== pkce.state)) {
    return false
  }
  if (queryState && queryState !== pkce.state) {
    return false
  }
  return true
}

function classifyPkceExchangeError(error: {
  status: number
  code?: string | undefined
  message: string
}): 'rate_limited' | 'otp_expired' | 'oauth_failed' {
  if (error.status === 429 || error.code === 'over_request_rate_limit') {
    return 'rate_limited'
  }
  if (error.code === 'otp_expired' || /otp_expired|expired/i.test(error.message)) {
    return 'otp_expired'
  }
  return 'oauth_failed'
}

/**
 * PKCE / email-confirm / recovery / OAuth callback.
 * Exchanges `code` + HttpOnly verifier cookie, verifies `state`, sets session cookies, redirects into the app.
 */
export async function handleAuthCallback(input: AuthHandlerInput): Promise<Response> {
  const state = prepare(input)
  const { request, ctx } = state
  const url = new URL(request.url)
  const code = url.searchParams.get('code')
  const queryState = url.searchParams.get('state')
  const errorCode = url.searchParams.get('error_code')
  const errorDescription =
    url.searchParams.get('error_description') || url.searchParams.get('error') || null

  const pkce = readPkceCookie(request)

  const fail = (reason: string) => {
    clearPkceCookie(ctx)
    return redirectNoStore(`/login?error=${reason}`, 302, ctx.jar)
  }

  if (errorDescription) {
    return fail(classifyCallbackQueryError(errorCode, errorDescription))
  }

  if (!code || !pkce?.verifier) return fail('pkce_missing')
  if (!isValidCallbackState(pkce, queryState)) return fail('oauth_failed')
  if (!state.env) return fail('config')

  const client = createAuthRestClient(state.env)
  const result = await client.exchangePkce(code, pkce.verifier)

  if (!result.ok) {
    return fail(classifyPkceExchangeError(result.error))
  }

  clearPkceCookie(ctx)
  applyTokenCookies(result.data, ctx)
  return redirectNoStore(safeAppRedirectPath(pkce.redirect, '/'), 302, ctx.jar)
}

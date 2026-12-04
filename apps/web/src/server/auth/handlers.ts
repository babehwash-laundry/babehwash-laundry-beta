import { z } from 'zod/v4-mini'
import { createAuthRestClient, type AuthTokenSuccess } from './auth-rest'
import {
  clearPkceCookie,
  cookieSecurityFromRequest,
  readAccessTokenCookie,
  readPkceCookie,
  setPkceCookie,
} from './cookies'
import { isSameOriginRequest } from './csrf'
import { getAuthServerEnv } from './env'
import { buildOAuthAuthorizeUrl } from './oauth'
import { createPkcePair, randomUrlSafeString, safeAppRedirectPath } from './pkce'
import { clientIpFromRequest, consumeRateLimit } from './rate-limit'
import { jsonNoStore, noContentNoStore, redirectNoStore } from './responses'
import { refreshSessionSerialized } from './refresh-lock'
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

async function readJsonBody(request: Request): Promise<unknown | null> {
  try {
    return await request.json()
  } catch {
    return null
  }
}

function csrfRejected(): Response {
  return jsonNoStore({ error: 'Invalid request origin' }, 403)
}

function rateLimited(retryAfterSec: number): Response {
  return jsonNoStore(
    {
      error: {
        code: 'rate_limited',
        message: 'Terlalu banyak percobaan. Coba lagi nanti.',
      },
    },
    429,
    {
      'Retry-After': String(retryAfterSec),
    },
  )
}

function configMissing(): Response {
  return jsonNoStore({ error: 'Authentication is not configured' }, 503)
}

function assertMutatingGuards(request: Request, rateLimitBucket?: string): Response | null {
  if (!isSameOriginRequest(request)) return csrfRejected()
  if (rateLimitBucket) {
    const ip = clientIpFromRequest(request)
    const result = consumeRateLimit(`${rateLimitBucket}:${ip}`)
    if (!result.allowed) return rateLimited(result.retryAfterSec)
  }
  return null
}

function mapAuthFailureStatus(status: number): number {
  if (status === 0) return 502
  if (status === 429) return 429
  if (status >= 400 && status < 500) return status
  return 502
}

function absoluteAppUrl(request: Request, path: string): string {
  const origin = new URL(request.url).origin
  return `${origin}${safeAppRedirectPath(path)}`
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

export async function handleAuthLogin({ request }: { request: Request }): Promise<Response> {
  const guard = assertMutatingGuards(request, 'login')
  if (guard) return guard

  const env = await getAuthServerEnv()
  if (!env) return configMissing()

  const raw = await readJsonBody(request)
  const parsed = loginBodySchema.safeParse(raw)
  if (!parsed.success) {
    return jsonNoStore({ error: 'Invalid login payload' }, 400)
  }

  const client = createAuthRestClient(env)
  const email = parsed.data.email.trim().toLowerCase()
  const result = await client.passwordGrant(email, parsed.data.password)
  if (!result.ok) {
    const status =
      result.error.status === 400 || result.error.status === 401
        ? 401
        : mapAuthFailureStatus(result.error.status)
    return jsonNoStore(
      { error: status === 401 ? 'Invalid email or password' : result.error.message },
      status,
    )
  }

  const { expiresAt } = applyTokenCookies(result.data, request)
  return jsonNoStore({
    authenticated: true,
    email: result.data.user?.email?.trim().toLowerCase() ?? email,
    expiresAt,
    organizationId: null,
  })
}

export async function handleAuthSignup({ request }: { request: Request }): Promise<Response> {
  const guard = assertMutatingGuards(request, 'signup')
  if (guard) return guard

  const env = await getAuthServerEnv()
  if (!env) return configMissing()

  const raw = await readJsonBody(request)
  const parsed = signupBodySchema.safeParse(raw)
  if (!parsed.success) {
    return jsonNoStore({ error: 'Invalid signup payload' }, 400)
  }

  const security = cookieSecurityFromRequest(request)
  const email = parsed.data.email.trim().toLowerCase()
  const redirectPath = safeAppRedirectPath(parsed.data.redirectTo, '/login')
  const pkce = await createPkcePair()
  const state = randomUrlSafeString(16)
  setPkceCookie({ state, verifier: pkce.verifier, redirect: redirectPath }, security)

  const client = createAuthRestClient(env)
  const result = await client.signup({
    email,
    password: parsed.data.password,
    emailRedirectTo: absoluteAppUrl(request, '/api/auth/callback'),
    codeChallenge: pkce.challenge,
    codeChallengeMethod: 's256',
  })

  if (!result.ok) {
    clearPkceCookie(security)
    return jsonNoStore(
      { error: result.error.message || 'Signup failed' },
      mapAuthFailureStatus(result.error.status),
    )
  }

  if (isTokenPayload(result.data)) {
    clearPkceCookie(security)
    const { expiresAt } = applyTokenCookies(result.data, request)
    return jsonNoStore({
      authenticated: true,
      requiresConfirmation: false,
      email: result.data.user?.email?.trim().toLowerCase() ?? email,
      expiresAt,
      organizationId: null,
    })
  }

  return jsonNoStore({
    authenticated: false,
    requiresConfirmation: true,
    email,
    expiresAt: null,
    organizationId: null,
  })
}

export async function handleAuthLogout({ request }: { request: Request }): Promise<Response> {
  const guard = assertMutatingGuards(request)
  if (guard) return guard

  const accessToken = readAccessTokenCookie()
  const env = await getAuthServerEnv()
  if (env && accessToken) {
    const client = createAuthRestClient(env)
    await client.logout(accessToken, 'global')
  }

  clearSessionCookies(request)
  return noContentNoStore()
}

export async function handleAuthRefresh({ request }: { request: Request }): Promise<Response> {
  const guard = assertMutatingGuards(request)
  if (guard) return guard

  const result = await refreshSessionSerialized(request)
  if (!result.ok) {
    if (result.status === 503) return configMissing()
    return jsonNoStore({ error: result.message, authenticated: false }, result.status)
  }

  return jsonNoStore({
    authenticated: true,
    email: result.tokens.user?.email?.trim().toLowerCase() ?? null,
    expiresAt: result.expiresAt,
    organizationId: readPublicAuthSession().organizationId,
  })
}

export async function handleAuthSession(): Promise<Response> {
  return jsonNoStore(readPublicAuthSession())
}

export async function handleAuthForgotPassword({
  request,
}: {
  request: Request
}): Promise<Response> {
  const guard = assertMutatingGuards(request, 'recover')
  if (guard) return guard

  const env = await getAuthServerEnv()
  if (!env) return configMissing()

  const raw = await readJsonBody(request)
  const parsed = forgotBodySchema.safeParse(raw)
  if (!parsed.success) {
    return jsonNoStore({ error: 'Invalid email' }, 400)
  }

  const security = cookieSecurityFromRequest(request)
  const email = parsed.data.email.trim().toLowerCase()
  const redirectPath = safeAppRedirectPath(parsed.data.redirectTo, '/reset-password')
  const pkce = await createPkcePair()
  const state = randomUrlSafeString(16)
  setPkceCookie({ state, verifier: pkce.verifier, redirect: redirectPath }, security)

  const client = createAuthRestClient(env)
  // Anti-enumeration: always return the same success shape.
  await client.recover({
    email,
    redirectTo: absoluteAppUrl(request, '/api/auth/callback'),
    codeChallenge: pkce.challenge,
    codeChallengeMethod: 's256',
  })

  return jsonNoStore({ ok: true })
}

export async function handleAuthResetPassword({
  request,
}: {
  request: Request
}): Promise<Response> {
  const guard = assertMutatingGuards(request)
  if (guard) return guard

  const env = await getAuthServerEnv()
  if (!env) return configMissing()

  const accessToken = readAccessTokenCookie()
  if (!accessToken) {
    return jsonNoStore({ error: 'Reset session missing or expired' }, 401)
  }

  const raw = await readJsonBody(request)
  const parsed = resetBodySchema.safeParse(raw)
  if (!parsed.success) {
    return jsonNoStore({ error: 'Invalid password payload' }, 400)
  }

  const client = createAuthRestClient(env)
  const result = await client.updateUser(accessToken, { password: parsed.data.password })
  if (!result.ok) {
    return jsonNoStore(
      { error: result.error.message || 'Could not update password' },
      mapAuthFailureStatus(result.error.status === 401 ? 401 : result.error.status),
    )
  }

  return jsonNoStore({ ok: true })
}

export async function handleAuthUserPatch({ request }: { request: Request }): Promise<Response> {
  const guard = assertMutatingGuards(request)
  if (guard) return guard

  const env = await getAuthServerEnv()
  if (!env) return configMissing()

  const accessToken = readAccessTokenCookie()
  if (!accessToken) {
    return jsonNoStore({ error: 'Not authenticated' }, 401)
  }

  const raw = await readJsonBody(request)
  const parsed = userPatchSchema.safeParse(raw)
  if (!parsed.success) {
    return jsonNoStore({ error: 'Invalid user payload' }, 400)
  }

  const patch: { email?: string; password?: string } = {}
  if (parsed.data.email) patch.email = parsed.data.email.trim().toLowerCase()
  if (parsed.data.password) patch.password = parsed.data.password
  if (!patch.email && !patch.password) {
    return jsonNoStore({ error: 'No updates provided' }, 400)
  }

  const client = createAuthRestClient(env)
  const result = await client.updateUser(accessToken, patch)
  if (!result.ok) {
    return jsonNoStore(
      { error: result.error.message || 'Could not update user' },
      mapAuthFailureStatus(result.error.status),
    )
  }

  const updatedEmail = result.data.email?.trim().toLowerCase() ?? null
  const pendingEmail = result.data.new_email?.trim().toLowerCase() ?? null
  const requiresConfirmation = Boolean(
    pendingEmail || (patch.email && updatedEmail && updatedEmail !== patch.email),
  )

  return jsonNoStore({
    ok: true,
    email: updatedEmail,
    requiresConfirmation,
  })
}

/**
 * Google OAuth start: store PKCE + state in a short-lived HttpOnly cookie, then redirect
 * the browser to Supabase `/auth/v1/authorize` (which forwards to Google).
 */
export async function handleGoogleOAuthStart({ request }: { request: Request }): Promise<Response> {
  const ip = clientIpFromRequest(request)
  const limited = consumeRateLimit(`oauth-google:${ip}`)
  if (!limited.allowed) {
    return redirectNoStore('/login?error=rate_limited')
  }

  const env = await getAuthServerEnv()
  if (!env) {
    return redirectNoStore('/login?error=config')
  }

  const url = new URL(request.url)
  const redirectPath = safeAppRedirectPath(url.searchParams.get('redirect'), '/')
  const security = cookieSecurityFromRequest(request)
  const pkce = await createPkcePair()
  const state = randomUrlSafeString(16)

  setPkceCookie({ state, verifier: pkce.verifier, redirect: redirectPath }, security)

  const authorizeUrl = buildOAuthAuthorizeUrl({
    supabaseUrl: env.supabaseUrl,
    provider: 'google',
    redirectTo: absoluteAppUrl(request, '/api/auth/callback'),
    codeChallenge: pkce.challenge,
    codeChallengeMethod: 's256',
  })

  return redirectNoStore(authorizeUrl)
}

/**
 * PKCE / email-confirm / recovery / OAuth callback.
 * Exchanges `code` + HttpOnly verifier cookie, sets session cookies, redirects into the app.
 */
export async function handleAuthCallback({ request }: { request: Request }): Promise<Response> {
  const url = new URL(request.url)
  const code = url.searchParams.get('code')
  const state = url.searchParams.get('state')
  const errorDescription =
    url.searchParams.get('error_description') || url.searchParams.get('error') || null

  const security = cookieSecurityFromRequest(request)
  const pkce = readPkceCookie()

  if (errorDescription) {
    clearPkceCookie(security)
    const target = safeAppRedirectPath(pkce?.redirect, '/login')
    return redirectNoStore(`${target}?error=${encodeURIComponent(errorDescription)}`)
  }

  if (!code) {
    clearPkceCookie(security)
    return redirectNoStore('/login?error=missing_code')
  }

  if (!pkce?.verifier) {
    clearPkceCookie(security)
    return redirectNoStore('/login?error=missing_pkce')
  }

  if (state && pkce.state && state !== pkce.state) {
    clearPkceCookie(security)
    return redirectNoStore('/login?error=invalid_state')
  }

  const env = await getAuthServerEnv()
  if (!env) {
    clearPkceCookie(security)
    return redirectNoStore('/login?error=config')
  }

  const client = createAuthRestClient(env)
  const result = await client.exchangePkce(code, pkce.verifier)
  clearPkceCookie(security)

  if (!result.ok) {
    return redirectNoStore(
      `/login?error=${encodeURIComponent(result.error.message || 'callback_failed')}`,
    )
  }

  applyTokenCookies(result.data, request)
  const redirectTo = safeAppRedirectPath(pkce.redirect, '/')
  // Recovery flows land on reset-password; email confirm typically /login or stored redirect.
  return redirectNoStore(redirectTo)
}

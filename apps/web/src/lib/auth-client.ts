import { z } from 'zod/v4-mini'
import { authFlowCopy, classifyLoginError, classifyThrown, LoginError } from './login'
import { fetchMe } from './me'
import {
  clearClientSession,
  isSessionExpired,
  isSessionNearExpiry,
  writeClientSession,
  type ClientSession,
} from './session'

let logoutUntil = 0

export function markLogout(now = Date.now()) {
  logoutUntil = now + 2000
}

export function isLogoutInProgress(now = Date.now()) {
  return now < logoutUntil
}

const PublicAuthSessionSchema = z.object({
  authenticated: z.boolean(),
  email: z.nullable(z.string()),
  expiresAt: z.nullable(z.number()),
  organizationId: z.nullable(z.string()),
  requiresConfirmation: z.optional(z.boolean()),
})

type PublicAuthSession = z.infer<typeof PublicAuthSessionSchema>

function toClientSession(data: PublicAuthSession): ClientSession {
  return {
    email: (data.email ?? '').trim().toLowerCase(),
    expiresAt: data.expiresAt,
    organizationId: data.organizationId,
  }
}

async function parseAuthJson(response: Response): Promise<unknown> {
  try {
    return await response.json()
  } catch {
    return null
  }
}

function isConfigErrorPayload(payload: unknown): boolean {
  if (!payload || typeof payload !== 'object') return false
  const record = payload as { code?: unknown; error?: unknown }
  if (record.code === 'config') return true
  if (typeof record.error === 'string' && /konfigurasi|configured/i.test(record.error)) {
    return true
  }
  if (record.error && typeof record.error === 'object') {
    const nested = record.error as { code?: unknown }
    if (nested.code === 'config') return true
  }
  return false
}

function authErrorKind(
  response: Response,
  payload: unknown,
): 'credentials' | 'network' | 'config' | 'rateLimit' | 'unknown' {
  if (response.status === 503) return isConfigErrorPayload(payload) ? 'config' : 'network'
  if (response.status === 429) return 'rateLimit'
  if (response.status === 401 || response.status === 400) return 'credentials'
  if (response.status === 0) return 'network'
  if (payload && typeof payload === 'object') {
    const error = (payload as { error?: unknown }).error
    if (typeof error === 'string') {
      return classifyLoginError({ message: error, status: response.status })
    }
    if (error && typeof error === 'object') {
      const record = error as { code?: unknown; message?: unknown }
      return classifyLoginError({
        message: typeof record.message === 'string' ? record.message : undefined,
        code: typeof record.code === 'string' ? record.code : undefined,
        status: response.status,
      })
    }
  }
  return classifyLoginError({ status: response.status })
}

async function authFetch(path: string, init?: RequestInit): Promise<Response> {
  const hasJsonBody = Boolean(init?.body) && !(init?.body instanceof FormData)
  return fetch(path, {
    ...init,
    credentials: 'same-origin',
    cache: 'no-store',
    headers: {
      Accept: 'application/json',
      ...(hasJsonBody ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers ?? {}),
    },
  })
}

export async function fetchAuthSession(): Promise<PublicAuthSession | null> {
  try {
    const response = await authFetch('/api/auth/session', { method: 'GET' })
    if (!response.ok) return null
    const parsed = PublicAuthSessionSchema.safeParse(await parseAuthJson(response))
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}

export async function refreshAuthSession(): Promise<PublicAuthSession | null> {
  try {
    const response = await authFetch('/api/auth/refresh', { method: 'POST' })
    if (!response.ok) return null
    const parsed = PublicAuthSessionSchema.safeParse(await parseAuthJson(response))
    return parsed.success && parsed.data.authenticated ? parsed.data : null
  } catch {
    return null
  }
}

function authRedirectUrl(path: string) {
  if (typeof window === 'undefined') return undefined
  return `${window.location.origin}${path}`
}

export async function restoreSession(now = Date.now()) {
  try {
    let publicSession = await fetchAuthSession()
    if (!publicSession?.authenticated) {
      clearClientSession()
      return { session: null, expired: false }
    }

    let client = toClientSession(publicSession)
    if (isSessionExpired(client, now) || isSessionNearExpiry(client, now)) {
      const refreshed = await refreshAuthSession()
      if (!refreshed?.authenticated) {
        clearClientSession()
        markLogout(now)
        return { session: null, expired: true }
      }
      client = toClientSession(refreshed)
    }

    if (isSessionExpired(client, now)) {
      clearClientSession()
      markLogout(now)
      return { session: null, expired: true }
    }

    writeClientSession(client)
    return { session: client, expired: false }
  } catch (error) {
    if (classifyThrown(error) === 'network') return { session: null, expired: false }
    return { session: null, expired: false }
  }
}

export async function signIn(email: string, password: string) {
  const normalized = email.trim().toLowerCase()

  let response: Response
  try {
    response = await authFetch('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: normalized, password }),
    })
  } catch (error) {
    throw new LoginError(classifyThrown(error))
  }

  const payload = await parseAuthJson(response)
  if (!response.ok) {
    throw new LoginError(authErrorKind(response, payload))
  }

  const parsed = PublicAuthSessionSchema.safeParse(payload)
  if (!parsed.success || !parsed.data.authenticated) {
    throw new LoginError('unknown')
  }

  const session = toClientSession(parsed.data)
  writeClientSession(session)

  try {
    const me = await fetchMe()
    const nextSession: ClientSession = {
      ...session,
      organizationId: me.activeOrganizationId ?? session.organizationId,
    }
    writeClientSession(nextSession)
    return { session: nextSession, me }
  } catch (error) {
    clearClientSession()
    markLogout()
    try {
      await authFetch('/api/auth/logout', { method: 'POST' })
    } catch {
      // Ignore logout failures during rollback
    }
    throw error
  }
}

export async function signOut(options?: { keepProfile?: boolean }) {
  markLogout()
  clearClientSession(options)
  try {
    await authFetch('/api/auth/logout', { method: 'POST' })
  } catch {
    // Ignore network errors during logout cleanup
  }
}

export function applyPublicSession(data: {
  authenticated: boolean
  email: string | null
  expiresAt: number | null
  organizationId: string | null
}): ClientSession | null {
  if (!data.authenticated) {
    clearClientSession()
    return null
  }
  const next = toClientSession(data)
  if (isSessionExpired(next, Date.now())) {
    clearClientSession()
    return null
  }
  writeClientSession(next)
  return next
}

export async function updateAuthEmail(email: string): Promise<{ requiresConfirmation: boolean }> {
  const normalized = email.trim().toLowerCase()

  let response: Response
  try {
    response = await authFetch('/api/auth/user', {
      method: 'PATCH',
      body: JSON.stringify({ email: normalized }),
    })
  } catch (error) {
    throw new Error(
      classifyThrown(error) === 'network'
        ? 'Tidak bisa menghubungi server. Coba lagi.'
        : 'Gagal memperbarui email autentikasi.',
    )
  }

  const payload = await parseAuthJson(response)
  if (!response.ok) {
    const message =
      payload &&
      typeof payload === 'object' &&
      typeof (payload as { error?: unknown }).error === 'string'
        ? (payload as { error: string }).error
        : 'Gagal memperbarui email autentikasi.'
    throw new Error(message)
  }

  const parsed = z
    .object({
      ok: z.optional(z.boolean()),
      email: z.optional(z.nullable(z.string())),
      requiresConfirmation: z.optional(z.boolean()),
    })
    .safeParse(payload)

  return { requiresConfirmation: Boolean(parsed.success && parsed.data.requiresConfirmation) }
}

export async function updateAuthPassword(password: string): Promise<void> {
  let response: Response
  try {
    response = await authFetch('/api/auth/user', {
      method: 'PATCH',
      body: JSON.stringify({ password }),
    })
  } catch (error) {
    throw new Error(
      classifyThrown(error) === 'network'
        ? 'Tidak bisa menghubungi server. Coba lagi.'
        : 'Gagal memperbarui kata sandi.',
    )
  }

  if (!response.ok) {
    const payload = await parseAuthJson(response)
    const message =
      payload &&
      typeof payload === 'object' &&
      typeof (payload as { error?: unknown }).error === 'string'
        ? (payload as { error: string }).error
        : 'Gagal memperbarui kata sandi.'
    throw new Error(message)
  }
}

function throwSignUpError(response: Response, payload: unknown): never {
  const kind = authErrorKind(response, payload)
  if (kind === 'config' || kind === 'rateLimit' || kind === 'network') {
    throw new LoginError(kind)
  }
  const rawError =
    (response.status === 400 || response.status === 422) &&
    payload &&
    typeof payload === 'object' &&
    typeof (payload as { error?: unknown }).error === 'string'
      ? (payload as { error: string }).error.trim()
      : ''
  throw new Error(rawError || authFlowCopy.signupFailed)
}

function toSignUpError(error: unknown): Error {
  if (error instanceof LoginError) return error
  const kind = classifyThrown(error)
  if (kind === 'network' || kind === 'rateLimit') return new LoginError(kind)
  if (error instanceof Error && error.message.trim().length > 0) return error
  return new Error(authFlowCopy.signupFailed)
}

/**
 * Registers a new account. Returns `requiresConfirmation: true` when email
 * confirmation is required before a session is issued.
 */
export async function signUp(
  email: string,
  password: string,
): Promise<{ requiresConfirmation: boolean }> {
  const normalized = email.trim().toLowerCase()
  try {
    const redirectTo = authRedirectUrl('/login')
    const response = await authFetch('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({
        email: normalized,
        password,
        ...(redirectTo ? { redirectTo: '/login' } : {}),
      }),
    })
    const payload = await parseAuthJson(response)
    if (!response.ok) throwSignUpError(response, payload)

    const parsed = PublicAuthSessionSchema.safeParse(payload)
    if (!parsed.success) throw new Error(authFlowCopy.signupFailed)

    if (parsed.data.authenticated) {
      applyPublicSession(parsed.data)
      return { requiresConfirmation: false }
    }
    return { requiresConfirmation: parsed.data.requiresConfirmation ?? true }
  } catch (error) {
    throw toSignUpError(error)
  }
}

/**
 * Sends a password reset email. Never reveals whether the email is registered:
 * only config/network failures are surfaced.
 */
export async function requestPasswordReset(email: string): Promise<void> {
  const normalized = email.trim().toLowerCase()
  try {
    const response = await authFetch('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({
        email: normalized,
        redirectTo: '/reset-password',
      }),
    })
    if (response.status === 503) {
      const payload = await parseAuthJson(response)
      throw new LoginError(authErrorKind(response, payload))
    }
    if (response.status === 429) throw new LoginError('rateLimit')
    if (!response.ok && response.status !== 400) {
      const payload = await parseAuthJson(response)
      const kind = authErrorKind(response, payload)
      if (kind === 'rateLimit' || kind === 'config' || kind === 'network') {
        throw new LoginError(kind)
      }
      if (response.status === 0 || response.status >= 500) throw new LoginError('network')
    }
  } catch (error) {
    if (error instanceof LoginError) throw error
    const kind = classifyThrown(error)
    if (kind === 'network' || kind === 'rateLimit') throw new LoginError(kind)
  }
}

/** Sets a new password for the user in the current (recovery) session. */
export async function updatePassword(password: string): Promise<void> {
  try {
    const response = await authFetch('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ password }),
    })
    const payload = await parseAuthJson(response)
    if (!response.ok) {
      throw new LoginError(authErrorKind(response, payload))
    }
  } catch (error) {
    if (error instanceof LoginError) throw error
    throw new LoginError(classifyThrown(error))
  }
}

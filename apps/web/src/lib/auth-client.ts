import type { Session } from '@supabase/supabase-js'
import { classifyLoginError, classifyThrown, LoginError } from './login'
import { fetchMe } from './me'
import { hasSupabaseConfig } from './public-env'
import {
  clearClientSession,
  isSessionExpired,
  writeClientSession,
  type ClientSession,
} from './session'
import { clearSessionCookie, syncSessionCookie } from './session-cookie'
import { getSupabase } from './supabase'

const FAST_RESTORE_BUFFER_MS = 60_000

let logoutUntil = 0

export function markLogout(now = Date.now()) {
  logoutUntil = now + 2000
}

export function isLogoutInProgress(now = Date.now()) {
  return now < logoutUntil
}

function sessionFromSupabase(session: Session, fallbackEmail: string): ClientSession {
  return {
    accessToken: session.access_token,
    expiresAt: session.expires_at ?? null,
    email: session.user.email ?? fallbackEmail,
  }
}

function deriveSupabaseStorageKey(supabaseUrl: string | undefined): string | null {
  if (!supabaseUrl) return null
  try {
    const host = new URL(supabaseUrl).hostname
    const ref = host.split('.')[0]
    return ref ? `sb-${ref}-auth-token` : null
  } catch {
    return null
  }
}

/**
 * Reads Supabase's persisted session directly from `localStorage` without
 * importing `@supabase/supabase-js` on the critical boot path.
 * Returns a valid `ClientSession` only when the access token has at least
 * `FAST_RESTORE_BUFFER_MS` of remaining lifetime; otherwise returns `null`
 * so the caller falls back to the full Supabase client (for refresh/signOut).
 */
export function readStoredSupabaseSession(
  now = Date.now(),
  storage: Storage | null = typeof window !== 'undefined' ? window.localStorage : null,
  supabaseUrl: string | undefined = import.meta.env.VITE_SUPABASE_URL,
): ClientSession | null {
  if (!storage) return null

  const candidateKeys: string[] = []
  const primaryKey = deriveSupabaseStorageKey(supabaseUrl)
  if (primaryKey) candidateKeys.push(primaryKey)

  try {
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i)
      if (key && /^sb-[a-z0-9-]+-auth-token$/i.test(key) && !candidateKeys.includes(key)) {
        candidateKeys.push(key)
      }
    }
  } catch {
    // Ignore storage iteration errors.
  }

  for (const key of candidateKeys) {
    let raw: string | null = null
    try {
      raw = storage.getItem(key)
    } catch {
      continue
    }
    if (!raw) continue

    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>
      const accessToken = typeof parsed.access_token === 'string' ? parsed.access_token : ''
      const expiresAt =
        typeof parsed.expires_at === 'number' && Number.isFinite(parsed.expires_at)
          ? parsed.expires_at
          : null
      const userObj =
        parsed.user && typeof parsed.user === 'object'
          ? (parsed.user as Record<string, unknown>)
          : null
      const email = typeof userObj?.email === 'string' ? userObj.email : ''

      if (!accessToken || expiresAt === null) continue
      if (expiresAt * 1000 <= now + FAST_RESTORE_BUFFER_MS) continue

      const session: ClientSession = { accessToken, expiresAt, email }
      if (isSessionExpired(session, now)) continue
      return session
    } catch {
      continue
    }
  }

  return null
}

// Synchronously hydrate in-memory sessionStore on browser boot so SSR-hydrated
// child routes never fire initial queries with a missing Authorization header.
if (typeof window !== 'undefined') {
  const initialSession = readStoredSupabaseSession()
  if (initialSession) {
    writeClientSession(initialSession)
  }
}

export async function restoreSession(now = Date.now()) {
  if (!hasSupabaseConfig()) {
    clearClientSession()
    return { session: null, expired: false }
  }

  const fastSession = readStoredSupabaseSession(now)
  if (fastSession) {
    writeClientSession(fastSession)
    return { session: fastSession, expired: false }
  }

  const supabase = await getSupabase()
  if (!supabase) {
    clearClientSession()
    return { session: null, expired: false }
  }

  try {
    const { data, error } = await supabase.auth.getSession()
    if (error || !data.session) {
      clearClientSession()
      return { session: null, expired: false }
    }

    const session = sessionFromSupabase(data.session, '')
    if (isSessionExpired(session, now)) {
      clearClientSession()
      markLogout(now)
      await supabase.auth.signOut()
      return { session: null, expired: true }
    }

    writeClientSession(session)
    return { session, expired: false }
  } catch (error) {
    if (classifyThrown(error) === 'network') return { session: null, expired: false }
    return { session: null, expired: false }
  }
}

export async function signIn(email: string, password: string) {
  const normalized = email.trim().toLowerCase()
  const session = await createSession(normalized, password)

  try {
    const me = await fetchMe(session.accessToken)
    await syncSessionCookie(session, me.activeOrganizationId)
    return { session, me }
  } catch (error) {
    clearClientSession()
    markLogout()
    const supabase = await getSupabase()
    await supabase?.auth.signOut()
    throw error
  }
}

async function createSession(email: string, password: string): Promise<ClientSession> {
  if (!hasSupabaseConfig()) throw new LoginError('config')

  try {
    const supabase = await getSupabase()
    if (!supabase) throw new LoginError('config')

    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error || !data.session) throw new LoginError(classifyLoginError(error))

    const session = sessionFromSupabase(data.session, email)
    writeClientSession(session)
    return session
  } catch (error) {
    if (error instanceof LoginError) throw error
    throw new LoginError(classifyThrown(error))
  }
}

export async function signOut(options?: { keepProfile?: boolean }) {
  markLogout()
  clearClientSession(options)
  clearSessionCookie()
  const supabase = await getSupabase()
  await supabase?.auth.signOut()
}

export function applySupabaseSession(session: Session) {
  const next = sessionFromSupabase(session, session.user.email ?? '')
  if (isSessionExpired(next, Date.now())) {
    clearClientSession()
    return null
  }
  writeClientSession(next)
  void syncSessionCookie(next)
  return next
}

export async function updateAuthEmail(email: string): Promise<{ requiresConfirmation: boolean }> {
  const normalized = email.trim().toLowerCase()
  if (!hasSupabaseConfig()) {
    return { requiresConfirmation: false }
  }

  const supabase = await getSupabase()
  if (!supabase) {
    return { requiresConfirmation: false }
  }

  const { data, error } = await supabase.auth.updateUser({ email: normalized })
  if (error) {
    throw new Error(error.message || 'Gagal memperbarui email autentikasi.')
  }

  const updatedEmail = data.user?.email?.trim().toLowerCase()
  const pendingEmail = data.user?.new_email?.trim().toLowerCase()
  const requiresConfirmation = Boolean(
    pendingEmail || (updatedEmail && updatedEmail !== normalized),
  )

  return { requiresConfirmation }
}

export async function updateAuthPassword(password: string): Promise<void> {
  if (!hasSupabaseConfig()) {
    return
  }

  const supabase = await getSupabase()
  if (!supabase) {
    return
  }

  const { error } = await supabase.auth.updateUser({ password })
  if (error) {
    throw new Error(error.message || 'Gagal memperbarui kata sandi.')
  }
}

async function requireSupabase() {
  if (!hasSupabaseConfig()) throw new LoginError('config')
  const supabase = await getSupabase()
  if (!supabase) throw new LoginError('config')
  return supabase
}

function authRedirectUrl(path: string) {
  if (typeof window === 'undefined') return undefined
  return `${window.location.origin}${path}`
}

/**
 * Registers a new account. Returns `requiresConfirmation: true` when Supabase
 * requires email confirmation before a session is issued.
 */
export async function signUp(
  email: string,
  password: string,
): Promise<{ requiresConfirmation: boolean }> {
  const normalized = email.trim().toLowerCase()
  try {
    const supabase = await requireSupabase()
    const redirectTo = authRedirectUrl('/login')
    const { data, error } = await supabase.auth.signUp({
      email: normalized,
      password,
      ...(redirectTo ? { options: { emailRedirectTo: redirectTo } } : {}),
    })
    if (error) throw new LoginError(classifyLoginError(error))
    if (data.session) {
      applySupabaseSession(data.session)
      return { requiresConfirmation: false }
    }
    return { requiresConfirmation: true }
  } catch (error) {
    if (error instanceof LoginError) throw error
    throw new LoginError(classifyThrown(error))
  }
}

/**
 * Sends a password reset email. Never reveals whether the email is registered:
 * only config/network failures are surfaced.
 */
export async function requestPasswordReset(email: string): Promise<void> {
  const normalized = email.trim().toLowerCase()
  try {
    const supabase = await requireSupabase()
    const redirectTo = authRedirectUrl('/reset-password')
    const { error } = await supabase.auth.resetPasswordForEmail(
      normalized,
      redirectTo ? { redirectTo } : undefined,
    )
    if (error && classifyLoginError(error) === 'network') throw new LoginError('network')
  } catch (error) {
    if (error instanceof LoginError) throw error
    const kind = classifyThrown(error)
    if (kind === 'network') throw new LoginError('network')
  }
}

/** Sets a new password for the user in the current (recovery) session. */
export async function updatePassword(password: string): Promise<void> {
  try {
    const supabase = await requireSupabase()
    const { error } = await supabase.auth.updateUser({ password })
    if (error) throw new LoginError(classifyLoginError(error))
  } catch (error) {
    if (error instanceof LoginError) throw error
    throw new LoginError(classifyThrown(error))
  }
}

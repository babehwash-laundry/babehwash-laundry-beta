import { z } from 'zod/v4-mini'
import { profileStore } from '../stores/profile'
import { sessionStore } from '../stores/session'

export const sessionStorageKey = 'babehwash-laundry-beta.auth.session'
export const meSnapshotStorageKey = 'babehwash-laundry-beta.auth.me.snapshot'
export const dashboardSnapshotStorageKey = 'babehwash-laundry-beta.dashboard.snapshot'

/** Non-secret session metadata only — access/refresh tokens stay in HttpOnly BFF cookies. */
export const ClientSessionDTOSchema = z.object({
  email: z.string(),
  expiresAt: z.nullable(z.number()),
  organizationId: z.nullable(z.string()),
})

export type ClientSessionDTO = z.infer<typeof ClientSessionDTOSchema>
export type ClientSession = ClientSessionDTO

type SessionStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export function isSessionExpired(session: { expiresAt: number | null }, now: number) {
  if (session.expiresAt == null) return true
  return session.expiresAt * 1000 <= now
}

export function isSessionNearExpiry(
  session: { expiresAt: number | null },
  now = Date.now(),
  skewMs = 60_000,
) {
  if (session.expiresAt == null) return true
  return session.expiresAt * 1000 <= now + skewMs
}

export function readStoredSession(storage: Pick<Storage, 'getItem'>): ClientSessionDTO | null {
  const raw = storage.getItem(sessionStorageKey)
  if (!raw) return null

  try {
    const parsed = ClientSessionDTOSchema.safeParse(JSON.parse(raw))
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}

export function writeStoredSession(storage: Pick<Storage, 'setItem'>, session: ClientSessionDTO) {
  storage.setItem(sessionStorageKey, JSON.stringify(session))
}

export function clearStoredSession(storage: Pick<Storage, 'removeItem'>) {
  storage.removeItem(sessionStorageKey)
}

export function takeStoredSession(now: number, storage: SessionStorage) {
  const stored = readStoredSession(storage)
  if (!stored) return { session: null, expired: false }
  if (isSessionExpired(stored, now)) {
    clearStoredSession(storage)
    return { session: null, expired: true }
  }
  return { session: stored, expired: false }
}

export function sessionGate(input: {
  session: ClientSessionDTO | null
  expired: boolean
}):
  | { action: 'continue'; session: ClientSessionDTO }
  | { action: 'redirect-login'; alasan?: 'sesi-habis' } {
  if (input.expired) return { action: 'redirect-login', alasan: 'sesi-habis' }
  if (!input.session) return { action: 'redirect-login' }
  return { action: 'continue', session: input.session }
}

/** Internal paths only. Rejects absolute URLs and login page to prevent open redirects. */
export function safeInternalPath(value: string | undefined) {
  if (!value) return null
  if (!value.startsWith('/')) return null
  if (value.startsWith('//') || value.startsWith('/\\')) return null
  if (value.includes('://')) return null
  if (value === '/login' || value.startsWith('/login?') || value.startsWith('/login#')) return null
  return value
}

/**
 * Path to return to after login. Prefers the browser address bar, because the
 * router location can still be empty while a full page load is hydrating.
 */
export function currentInternalPath(fallbackPath?: string): string | null {
  const candidate = typeof window !== 'undefined' ? window.location.pathname : fallbackPath
  return safeInternalPath(candidate ?? undefined)
}

function browserStorage() {
  if (typeof window === 'undefined') return null
  return window.localStorage
}

function browserSessionStorage() {
  if (typeof window === 'undefined') return null
  try {
    return window.sessionStorage
  } catch {
    return null
  }
}

export function writeClientSession(session: ClientSessionDTO) {
  sessionStore.current.set(session)
  const storage = browserStorage()
  if (storage) clearStoredSession(storage)
}

export function clearClientSession(options?: { keepProfile?: boolean }) {
  sessionStore.current.set(null)
  if (!options?.keepProfile) {
    profileStore.current.set(null)
  }
  const storage = browserStorage()
  if (storage) clearStoredSession(storage)
  const tabStorage = browserSessionStorage()
  if (tabStorage) {
    tabStorage.removeItem(meSnapshotStorageKey)
    tabStorage.removeItem(dashboardSnapshotStorageKey)
  }
}

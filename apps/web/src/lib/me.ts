import { MeResponseDTOSchema, type MeResponseDTO } from '@babehwash-laundry-beta/shared/auth'
import { queryOptions } from '@tanstack/react-query'
import { z } from 'zod/v4-mini'
import { sessionStore } from '../stores/session'
import { loginCopy } from './login'
import { meSnapshotStorageKey, type ClientSessionDTO } from './session'
import { ApiClientRequestError } from '@/services/http'
import { getMe } from '@/services/me/get'

const meSnapshotSchema = z.object({
  userId: z.string().check(z.minLength(1)),
  email: z.string(),
  expiresAt: z.number(),
  me: MeResponseDTOSchema,
})

type SnapshotStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

function browserSessionStorage(): SnapshotStorage | null {
  if (typeof window === 'undefined') return null
  try {
    return window.sessionStorage
  } catch {
    return null
  }
}

export function decodeJwtClaims(token: string): { sub?: string; exp?: number } | null {
  const parts = token.split('.')
  if (parts.length !== 3 || !parts[1]) return null
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')
    const jsonStr =
      typeof atob === 'function' ? atob(padded) : Buffer.from(padded, 'base64').toString('utf-8')
    const parsed = JSON.parse(jsonStr) as Record<string, unknown>
    return {
      sub: typeof parsed.sub === 'string' && parsed.sub.length > 0 ? parsed.sub : undefined,
      exp: typeof parsed.exp === 'number' && Number.isFinite(parsed.exp) ? parsed.exp : undefined,
    }
  } catch {
    return null
  }
}

export function clearCachedMeSnapshot(
  storage: Pick<Storage, 'removeItem'> | null = browserSessionStorage(),
) {
  try {
    storage?.removeItem(meSnapshotStorageKey)
  } catch {
    // Ignore storage quota / security errors
  }
}

export function writeCachedMeSnapshot(
  me: MeResponseDTO,
  session: ClientSessionDTO | null = sessionStore.current.peek(),
  storage: Pick<Storage, 'setItem'> | null = browserSessionStorage(),
) {
  if (!storage || !session) return
  const claims = decodeJwtClaims(session.accessToken)
  const expiresAt = claims?.exp ?? session.expiresAt
  if (expiresAt == null || !Number.isFinite(expiresAt)) return

  const userId = claims?.sub ?? me.user.id
  const email = (session.email || me.user.email).trim().toLowerCase()

  try {
    storage.setItem(
      meSnapshotStorageKey,
      JSON.stringify({
        userId,
        email,
        expiresAt,
        me,
      }),
    )
  } catch {
    // Ignore storage errors.
  }
}

export function readCachedMeSnapshot(options?: {
  session?: ClientSessionDTO | null
  storage?: Pick<Storage, 'getItem' | 'removeItem'> | null
  now?: number
}): MeResponseDTO | undefined {
  const session = options?.session !== undefined ? options.session : sessionStore.current.peek()
  const storage = options?.storage !== undefined ? options.storage : browserSessionStorage()
  const now = options?.now ?? Date.now()

  if (!storage || !session) return undefined

  const claims = decodeJwtClaims(session.accessToken)
  const expiresAt = claims?.exp ?? session.expiresAt
  if (expiresAt == null || expiresAt * 1000 <= now) {
    clearCachedMeSnapshot(storage)
    return undefined
  }

  let raw: string | null = null
  try {
    raw = storage.getItem(meSnapshotStorageKey)
  } catch {
    return undefined
  }
  if (!raw) return undefined

  try {
    const parsed = meSnapshotSchema.safeParse(JSON.parse(raw))
    if (!parsed.success) {
      clearCachedMeSnapshot(storage)
      return undefined
    }

    const snapshot = parsed.data
    if (snapshot.expiresAt !== expiresAt || snapshot.expiresAt * 1000 <= now) {
      clearCachedMeSnapshot(storage)
      return undefined
    }

    if (claims?.sub && (snapshot.userId !== claims.sub || snapshot.me.user.id !== claims.sub)) {
      clearCachedMeSnapshot(storage)
      return undefined
    }

    const expectedEmail = session.email.trim().toLowerCase()
    if (expectedEmail && snapshot.email.toLowerCase() !== expectedEmail) {
      clearCachedMeSnapshot(storage)
      return undefined
    }

    return snapshot.me
  } catch {
    clearCachedMeSnapshot(storage)
    return undefined
  }
}

export class SessionExpiredError extends Error {
  constructor() {
    super(loginCopy.expired)
    this.name = 'SessionExpiredError'
  }
}

export class AuthRequestError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'AuthRequestError'
  }
}

export async function interpretMeResponse(response: Response): Promise<MeResponseDTO> {
  if (response.status === 401) {
    clearCachedMeSnapshot()
    throw new SessionExpiredError()
  }

  if (response.status === 403) throw new AuthRequestError(loginCopy.forbidden)

  if (response.status === 501) throw new AuthRequestError(loginCopy.profileUnavailable)

  if (!response.ok) throw new AuthRequestError(loginCopy.network)

  let payload: unknown
  try {
    payload = await response.json()
  } catch {
    throw new AuthRequestError(loginCopy.network)
  }

  const parsed = MeResponseDTOSchema.safeParse(payload)
  if (!parsed.success) throw new AuthRequestError(loginCopy.profile)
  return parsed.data
}

export async function fetchMe(accessToken: string): Promise<MeResponseDTO> {
  let me: MeResponseDTO
  try {
    me = await getMe({ accessToken })
  } catch (error) {
    if (error instanceof ApiClientRequestError) {
      if (error.status === 401) {
        clearCachedMeSnapshot()
        throw new SessionExpiredError()
      }
      if (error.status === 403) throw new AuthRequestError(loginCopy.forbidden)
      if (error.status === 501) throw new AuthRequestError(loginCopy.profileUnavailable)
      throw new AuthRequestError(loginCopy.network)
    }
    if (error instanceof z.core.$ZodError) {
      throw new AuthRequestError(loginCopy.profile)
    }
    throw new AuthRequestError(loginCopy.network)
  }

  const currentSession = sessionStore.current.peek()
  if (currentSession && currentSession.accessToken === accessToken) {
    writeCachedMeSnapshot(me, currentSession)
  }
  return me
}

export function meQueryOptions() {
  return queryOptions({
    queryKey: ['me'] as const,
    initialData: () => readCachedMeSnapshot(),
    initialDataUpdatedAt: 0,
    queryFn: () => {
      const accessToken = sessionStore.current.peek()?.accessToken
      if (!accessToken) {
        clearCachedMeSnapshot()
        throw new SessionExpiredError()
      }
      return fetchMe(accessToken)
    },
  })
}

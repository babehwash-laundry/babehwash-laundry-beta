export const SESSION_COOKIE_NAME = 'babehwash_laundry_beta_session'
export const ORG_COOKIE_NAME = 'babehwash_laundry_beta_org'

let lastSyncedKey: string | null = null

export function syncSessionCookie(
  session: { accessToken: string; expiresAt: number | null },
  organizationId?: string | null,
): Promise<void> {
  if (typeof window === 'undefined' || typeof fetch !== 'function') {
    return Promise.resolve()
  }
  const key = `${session.accessToken}:${organizationId ?? ''}`
  if (lastSyncedKey === key) {
    return Promise.resolve()
  }
  lastSyncedKey = key

  return fetch('/api/session', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      accessToken: session.accessToken,
      expiresAt: session.expiresAt,
      organizationId: organizationId ?? null,
    }),
  })
    .then(() => undefined)
    .catch(() => {
      if (lastSyncedKey === key) lastSyncedKey = null
    })
}

export function clearSessionCookie(): void {
  lastSyncedKey = null
  if (typeof window === 'undefined' || typeof fetch !== 'function') return
  void fetch('/api/session', {
    method: 'DELETE',
    credentials: 'same-origin',
  }).catch(() => {
    // Ignore network errors during logout cleanup
  })
}

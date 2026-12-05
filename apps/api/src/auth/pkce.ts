export type PkcePair = {
  verifier: string
  challenge: string
  method: 's256'
}

export type PkceCookiePayload = {
  state: string
  verifier: string
  redirect: string
  flow?: 'oauth' | 'email'
}

function bytesToBase64Url(bytes: ArrayBuffer | Uint8Array): string {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  let binary = ''
  for (let i = 0; i < view.length; i += 1) {
    binary += String.fromCharCode(view[i]!)
  }
  const base64 = typeof btoa === 'function' ? btoa(binary) : Buffer.from(view).toString('base64')
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

export function randomUrlSafeString(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength)
  crypto.getRandomValues(bytes)
  return bytesToBase64Url(bytes)
}

export async function createPkcePair(): Promise<PkcePair> {
  const verifier = randomUrlSafeString(32)
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  return {
    verifier,
    challenge: bytesToBase64Url(digest),
    method: 's256',
  }
}

export function serializePkceCookiePayload(payload: PkceCookiePayload): string {
  return JSON.stringify(payload)
}

export function parsePkceCookiePayload(raw: string | undefined | null): PkceCookiePayload | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>
    const state = typeof parsed.state === 'string' ? parsed.state : ''
    const verifier = typeof parsed.verifier === 'string' ? parsed.verifier : ''
    const redirect = typeof parsed.redirect === 'string' ? parsed.redirect : '/'
    const flow = parsed.flow === 'oauth' || parsed.flow === 'email' ? parsed.flow : undefined
    if (!state || !verifier) return null
    return flow ? { state, verifier, redirect, flow } : { state, verifier, redirect }
  } catch {
    return null
  }
}

/** Only allow same-app relative paths (open-redirect guard). */
export function safeAppRedirectPath(candidate: string | null | undefined, fallback = '/'): string {
  if (!candidate) return fallback
  const trimmed = candidate.trim()
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return fallback
  }
  return trimmed
}

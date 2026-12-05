export type AccessJwtClaims = {
  sub?: string
  email?: string
  exp?: number
}

function decodeBase64UrlJson(segment: string): Record<string, unknown> | null {
  try {
    const base64 = segment.replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')
    const jsonStr =
      typeof atob === 'function' ? atob(padded) : Buffer.from(padded, 'base64').toString('utf-8')
    const parsed = JSON.parse(jsonStr) as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
    return parsed as Record<string, unknown>
  } catch {
    return null
  }
}

/** Decode JWT payload claims without verifying signature (API JWKS verifies upstream). */
export function decodeAccessJwtClaims(token: string): AccessJwtClaims | null {
  const parts = token.split('.')
  if (parts.length !== 3 || !parts[1]) return null
  const parsed = decodeBase64UrlJson(parts[1])
  if (!parsed) return null

  return {
    sub: typeof parsed.sub === 'string' && parsed.sub.length > 0 ? parsed.sub : undefined,
    email: typeof parsed.email === 'string' && parsed.email.length > 0 ? parsed.email : undefined,
    exp: typeof parsed.exp === 'number' && Number.isFinite(parsed.exp) ? parsed.exp : undefined,
  }
}

export function accessCookieMaxAgeSeconds(
  expiresAt: number,
  nowSec = Math.floor(Date.now() / 1000),
) {
  return Math.min(86_400, Math.max(0, Math.floor(expiresAt - nowSec)))
}

import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod/v4-mini'
import { decodeJwtClaims } from '@/lib/me'
import { ORG_COOKIE_NAME, SESSION_COOKIE_NAME } from '@/lib/session-cookie'

const SessionCookieBodyDTOSchema = z.object({
  accessToken: z.string().check(z.minLength(1), z.maxLength(8192)),
  expiresAt: z.optional(z.nullable(z.number().check(z.int()))),
  organizationId: z.optional(z.nullable(z.uuid())),
})

function buildCookieHeader({
  name,
  value,
  maxAge,
  secure,
}: {
  name: string
  value: string
  maxAge: number
  secure: boolean
}): string {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.max(0, Math.floor(maxAge))}`,
  ]
  if (secure) parts.push('Secure')
  return parts.join('; ')
}

function isSecureRequest(request: Request): boolean {
  try {
    return new URL(request.url).protocol === 'https:'
  } catch {
    return false
  }
}

async function syncSessionCookieRoute({ request }: { request: Request }): Promise<Response> {
  let raw: unknown
  try {
    raw = await request.json()
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    })
  }

  const parsed = SessionCookieBodyDTOSchema.safeParse(raw)
  if (!parsed.success) {
    return new Response(JSON.stringify({ error: 'Invalid session payload' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    })
  }

  const { accessToken, expiresAt, organizationId } = parsed.data
  const nowSec = Math.floor(Date.now() / 1000)
  const claims = decodeJwtClaims(accessToken)
  const isMockToken = accessToken.startsWith('mock.')
  if (!claims && !isMockToken) {
    return new Response(JSON.stringify({ error: 'Invalid token format' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    })
  }

  const resolvedExp = claims?.exp ?? expiresAt ?? nowSec + 3600
  const maxAge = Math.min(86_400, resolvedExp - nowSec)
  if (maxAge <= 0) {
    return new Response(JSON.stringify({ error: 'Expired token' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    })
  }

  const secure = isSecureRequest(request)
  const headers = new Headers({ 'Cache-Control': 'no-store' })
  headers.append(
    'Set-Cookie',
    buildCookieHeader({ name: SESSION_COOKIE_NAME, value: accessToken, maxAge, secure }),
  )
  if (organizationId) {
    headers.append(
      'Set-Cookie',
      buildCookieHeader({ name: ORG_COOKIE_NAME, value: organizationId, maxAge, secure }),
    )
  }

  return new Response(null, { status: 204, headers })
}

async function clearSessionCookieRoute({ request }: { request: Request }): Promise<Response> {
  const secure = isSecureRequest(request)
  const headers = new Headers({ 'Cache-Control': 'no-store' })
  headers.append(
    'Set-Cookie',
    buildCookieHeader({ name: SESSION_COOKIE_NAME, value: '', maxAge: 0, secure }),
  )
  headers.append(
    'Set-Cookie',
    buildCookieHeader({ name: ORG_COOKIE_NAME, value: '', maxAge: 0, secure }),
  )
  return new Response(null, { status: 204, headers })
}

export const Route = createFileRoute('/api/session')({
  server: {
    handlers: {
      POST: syncSessionCookieRoute,
      DELETE: clearSessionCookieRoute,
    },
  },
})

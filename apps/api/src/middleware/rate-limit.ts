import type { MiddlewareHandler } from 'hono'
import type { ApiEnv } from '../env'
import { errorBody } from '../http/errors'

type RateLimiterBinding = { limit(options: { key: string }): Promise<{ success: boolean }> }

/**
 * Optional Cloudflare Rate Limiting binding (`RATE_LIMITER`). No-op when the
 * binding is absent (local dev, tests). Fails open if the binding errors.
 */
export function rateLimit(): MiddlewareHandler<ApiEnv> {
  return async (c, next) => {
    const limiter = (c.env as { RATE_LIMITER?: RateLimiterBinding } | undefined)?.RATE_LIMITER
    if (!limiter || c.req.method === 'OPTIONS' || c.req.path === '/health') {
      await next()
      return
    }

    const key = c.req.header('cf-connecting-ip') ?? 'anonymous'
    let allowed = true
    try {
      allowed = (await limiter.limit({ key })).success
    } catch {
      allowed = true
    }

    if (!allowed) {
      c.header('Retry-After', '60')
      return c.json(errorBody('rate_limited', 'Terlalu banyak permintaan'), 429)
    }
    await next()
  }
}

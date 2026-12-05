export type RateLimitBucket = {
  count: number
  resetAt: number
}

export type RateLimitOptions = {
  windowMs?: number
  max?: number
  now?: number
}

const DEFAULT_WINDOW_MS = 5 * 60 * 1000
/** Stay under Supabase Auth token endpoint default (~150 / 5 min / IP). */
const DEFAULT_MAX = 30

const buckets = new Map<string, RateLimitBucket>()

export function resetRateLimitStateForTests() {
  buckets.clear()
}

/**
 * Simple in-memory / IP rate limit for login, signup, and recover.
 * Workers memory is per-isolate — good enough for Phase 1 foundation.
 */
export function consumeRateLimit(
  key: string,
  options: RateLimitOptions = {},
): { allowed: boolean; remaining: number; retryAfterSec: number } {
  const windowMs = options.windowMs ?? DEFAULT_WINDOW_MS
  const max = options.max ?? DEFAULT_MAX
  const now = options.now ?? Date.now()

  const existing = buckets.get(key)
  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs })
    return { allowed: true, remaining: max - 1, retryAfterSec: Math.ceil(windowMs / 1000) }
  }

  if (existing.count >= max) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    }
  }

  existing.count += 1
  buckets.set(key, existing)
  return {
    allowed: true,
    remaining: Math.max(0, max - existing.count),
    retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
  }
}

export function clientIpFromRequest(request: Request): string {
  const forwarded =
    request.headers.get('cf-connecting-ip') ||
    request.headers.get('x-forwarded-for') ||
    request.headers.get('x-real-ip')
  if (forwarded) {
    return forwarded.split(',')[0]?.trim() || 'unknown'
  }
  return 'unknown'
}

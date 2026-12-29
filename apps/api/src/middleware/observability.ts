import type { Context, MiddlewareHandler } from 'hono'
import { requestId } from 'hono/request-id'
import type { ApiEnv } from '../env'

function writeLog(level: 'info' | 'error', payload: Record<string, unknown>) {
  const line = JSON.stringify({ level, ...payload })
  if (level === 'error') console.error(line)
  else console.log(line)
}

export function serializeError(err: unknown, depth = 0): Record<string, unknown> {
  if (err instanceof Error) {
    const extra: Record<string, unknown> = {}
    const record = err as Error & Record<string, unknown>
    for (const key of ['code', 'severity', 'detail', 'hint'] as const) {
      if (typeof record[key] === 'string' && record[key].length > 0) {
        extra[key] = record[key]
      }
    }
    if (depth < 2 && record.cause !== undefined) {
      extra.cause = serializeError(record.cause, depth + 1)
    }
    return { name: err.name, message: err.message, stack: err.stack, ...extra }
  }
  return { message: String(err) }
}

/** Sets `X-Request-Id` and emits one structured JSON access log per request. */
export function observability(): MiddlewareHandler<ApiEnv>[] {
  const logger: MiddlewareHandler<ApiEnv> = async (c, next) => {
    const start = Date.now()
    try {
      await next()
    } finally {
      writeLog('info', {
        type: 'access',
        requestId: c.get('requestId'),
        method: c.req.method,
        path: c.req.path,
        status: c.res.status,
        durationMs: Date.now() - start,
      })
    }
  }
  return [requestId() as MiddlewareHandler<ApiEnv>, logger]
}

/** Error reporting hook for `app.onError`; logs structured JSON with the request id. */
export function reportError(err: unknown, c: Context<ApiEnv>) {
  writeLog('error', {
    type: 'error',
    requestId: c.get('requestId'),
    method: c.req.method,
    path: c.req.path,
    error: serializeError(err),
  })
}

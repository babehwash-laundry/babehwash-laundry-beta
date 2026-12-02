import { Hono, type MiddlewareHandler } from 'hono'
import { cors } from 'hono/cors'
import { secureHeaders } from 'hono/secure-headers'
import { z } from 'zod/v4-mini'
import type { PrincipalLookup } from './auth/jwt'
import { createDatabase, getDevelopmentDatabase } from './db/client'
import { createDrizzleRepository } from './db/drizzle-repository'
import type { AppRepository } from './db/types'
import type { ApiEnv } from './env'
import { errorBody } from './http/errors'
import {
  captureAuthorization,
  requireOrganizationMember,
  requirePrincipal,
  resolveDatabaseUrl,
  type VerifyAccessToken,
} from './middleware/auth'
import { observability, reportError } from './middleware/observability'
import { rateLimit } from './middleware/rate-limit'
import { coreRoutes } from './routes/core'
import { healthRoutes } from './routes/health'
import { meRoutes } from './routes/me'

const defaultWebOrigins = ['http://localhost:3760', 'http://127.0.0.1:3760']

function webOrigins(raw: string | undefined) {
  const parsed =
    raw
      ?.split(',')
      .map((origin) => origin.trim())
      .filter((origin) => origin.length > 0) ?? []

  return parsed.length > 0 ? parsed : defaultWebOrigins
}

export function createApp(options?: {
  repository?: AppRepository
  verifyAccessToken?: VerifyAccessToken
  lookupPrincipal?: PrincipalLookup
}) {
  const app = new Hono<ApiEnv>()

  app.use('*', ...observability())
  app.use('*', secureHeaders())
  app.use('*', async (c, next) => {
    const middleware = cors({
      origin: webOrigins(c.env?.WEB_ORIGIN),
      allowHeaders: ['Content-Type', 'Authorization'],
      allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      maxAge: 86400,
    })

    return middleware(c, next)
  })

  app.use('*', async (c, next) => {
    const isWorkersRuntime =
      typeof navigator !== 'undefined' && navigator.userAgent === 'Cloudflare-Workers'
    const isDevelopment = c.env?.ENVIRONMENT === 'development' && !isWorkersRuntime
    const dbState: { current: ReturnType<typeof createDatabase> | null; owned: boolean } = {
      current: null,
      owned: false,
    }
    c.set('getDatabase', () => {
      if (dbState.current) return dbState.current
      const databaseUrl = resolveDatabaseUrl(c.env)
      if (!databaseUrl) return null
      if (isDevelopment) {
        dbState.current = getDevelopmentDatabase(databaseUrl)
        dbState.owned = false
      } else {
        dbState.current = createDatabase(databaseUrl)
        dbState.owned = true
      }
      return dbState.current
    })

    try {
      await next()
    } finally {
      if (dbState.current && dbState.owned) {
        const endPromise = dbState.current.client.end({ timeout: 1 })
        try {
          c.executionCtx.waitUntil(endPromise)
        } catch {
          await endPromise
        }
      }
    }
  })

  app.use('*', rateLimit())

  app.use(
    '*',
    captureAuthorization(options?.verifyAccessToken, { lookupPrincipal: options?.lookupPrincipal }),
  )

  app.route('/', healthRoutes)

  const injectMeRepository: MiddlewareHandler<ApiEnv> = async (c, next) => {
    if (options?.repository) {
      c.set('repository', options.repository)
      await next()
      return
    }

    const isGetMe = c.req.method === 'GET' && c.req.path === '/me'
    if (!isGetMe) {
      const database = c.get('getDatabase')()
      if (database) {
        c.set('repository', createDrizzleRepository(database.db))
      }
    }

    await next()
  }

  app.use('/me', injectMeRepository)
  app.use('/me/*', injectMeRepository)
  app.route('/', meRoutes)

  const organization = new Hono<ApiEnv>()
  organization.use('*', async (c, next) => {
    const organizationId = z.uuid().safeParse(c.req.param('organizationId'))
    if (!organizationId.success) {
      return c.json(errorBody('validation_error', 'organizationId: uuid tidak valid'), 400)
    }
    await next()
  })
  organization.use('*', requirePrincipal())
  organization.use('*', requireOrganizationMember())
  organization.use('*', async (c, next) => {
    if (options?.repository) {
      c.set('repository', options.repository)
      await next()
      return
    }

    const database = c.get('getDatabase')()
    if (!database) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    c.set('repository', createDrizzleRepository(database.db))
    await next()
  })
  organization.route('/', coreRoutes)

  app.route('/organizations/:organizationId', organization)

  app.notFound((c) => c.json(errorBody('not_found', 'Endpoint tidak ditemukan'), 404))
  app.onError((err, c) => {
    reportError(err, c)
    return c.json(errorBody('internal_error', 'Terjadi kesalahan'), 500)
  })

  return app
}

export const app = createApp()
export type AppType = typeof app

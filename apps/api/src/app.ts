import { Hono, type MiddlewareHandler } from 'hono'
import { cors } from 'hono/cors'
import { secureHeaders } from 'hono/secure-headers'
import { z } from 'zod/v4-mini'
import { AUTH_ROUTE_PREFIX } from './auth/contracts'
import { resolveAllowedWebOrigins } from './auth/env'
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
import { authRoutes } from './routes/auth'
import { coreRoutes } from './routes/core'
import { customersRoutes } from './routes/customers'
import { deliveriesRoutes } from './routes/deliveries'
import { healthRoutes } from './routes/health'
import { inventoryRoutes } from './routes/inventory'
import { organizationInvitationsRoutes, userInvitationsRoutes } from './routes/invitations'
import { masterRoutes } from './routes/master'
import { meRoutes } from './routes/me'
import { notificationRoutes } from './routes/notifications'
import { ordersRoutes, publicReceiptRoutes } from './routes/orders'
import { organizationRootRoutes, organizationSwitchRoutes } from './routes/organizations'
import { outletRoutes } from './routes/outlets'
import { productionRoutes } from './routes/production'
import { setupRoutes } from './routes/setup'

function mountOrganizationDomainRoutes(organization: Hono<ApiEnv>) {
  organization.route('/', coreRoutes)
  organization.route('/', organizationSwitchRoutes)
  organization.route('/setup', setupRoutes)
  organization.route('/invitations', organizationInvitationsRoutes)
  organization.route('/outlets', outletRoutes)
  organization.route('/', masterRoutes)
  organization.route('/inventory', inventoryRoutes)
  organization.route('/', customersRoutes)
  organization.route('/', ordersRoutes)
  organization.route('/', productionRoutes)
  organization.route('/', deliveriesRoutes)
  organization.route('/', notificationRoutes)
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
      origin: resolveAllowedWebOrigins(c.env?.WEB_ORIGIN),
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
        const usesHyperdrive = Boolean(c.env?.HYPERDRIVE?.connectionString)
        dbState.current = createDatabase(databaseUrl, {
          max: isWorkersRuntime ? 1 : 4,
          prepare: usesHyperdrive,
        })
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

  /** API-owned Auth BFF (ADR 0010): login/signup/logout/refresh/session/OAuth/callback. */
  app.route(AUTH_ROUTE_PREFIX, authRoutes)

  const injectMeRepository: MiddlewareHandler<ApiEnv> = async (c, next) => {
    if (options?.repository) {
      c.set('repository', options.repository)
      await next()
      return
    }

    const database = c.get('getDatabase')()
    if (database) {
      c.set('repository', createDrizzleRepository(database.db))
    }

    await next()
  }

  app.use('/me', injectMeRepository)
  app.use('/me/*', injectMeRepository)
  app.use('/organizations', injectMeRepository)
  app.use('/api/v1/organizations', injectMeRepository)
  app.use('/invitations/*', injectMeRepository)
  app.use('/api/v1/invitations/*', injectMeRepository)
  app.use('/api/v1/me/*', injectMeRepository)
  app.route('/', meRoutes)
  app.route('/organizations', organizationRootRoutes)
  app.route('/api/v1/organizations', organizationRootRoutes)
  app.route('/', userInvitationsRoutes)
  app.route('/api/v1', userInvitationsRoutes)

  const injectOrganizationRepository: MiddlewareHandler<ApiEnv> = async (c, next) => {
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
  }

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
  organization.use('*', injectOrganizationRepository)
  mountOrganizationDomainRoutes(organization)

  // Legacy org paths used by the web proxy (`/api/organizations/...` → `/organizations/...`).
  app.route('/organizations/:organizationId', organization)
  // Wave 3 `/api/v1` mount for laundry domain routes.
  app.route('/api/v1/organizations/:organizationId', organization)

  const injectPublicRepository: MiddlewareHandler<ApiEnv> = async (c, next) => {
    if (options?.repository) {
      c.set('repository', options.repository)
      await next()
      return
    }
    const database = c.get('getDatabase')()
    if (database) {
      c.set('repository', createDrizzleRepository(database.db))
    }
    await next()
  }

  // Legacy unprefixed public receipt path used by the web proxy (`/api/public/receipts/...`).
  app.use('/public/receipts', injectPublicRepository)
  app.use('/public/receipts/*', injectPublicRepository)
  app.route('/public/receipts', publicReceiptRoutes)
  app.use('/api/v1/public/receipts', injectPublicRepository)
  app.use('/api/v1/public/receipts/*', injectPublicRepository)
  app.route('/api/v1/public/receipts', publicReceiptRoutes)

  app.notFound((c) => c.json(errorBody('not_found', 'Endpoint tidak ditemukan'), 404))
  app.onError((err, c) => {
    reportError(err, c)
    return c.json(errorBody('internal_error', 'Terjadi kesalahan'), 500)
  })

  return app
}

export const app = createApp()
export type AppType = typeof app

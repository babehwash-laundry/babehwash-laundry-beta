import {
  canRunProduction,
  type MeResponseDTO,
  type RoleDTO,
} from '@babehwash-laundry-beta/shared/auth'
import {
  PaginationParamsDTOSchema,
  ProductionCheckInputDTOSchema,
  ProductionLookupParamsDTOSchema,
} from '@babehwash-laundry-beta/shared/contracts'
import { Hono, type Context } from 'hono'
import { z } from 'zod/v4-mini'
import { createDrizzleProductionRepository } from '../repositories/production/drizzle'
import type { ProductionRepository } from '../repositories/production/types'
import type { ApiEnv } from '../env'
import { RepositoryError, errorBody, formatZodError } from '../http/errors'
import { requireOrganizationRole } from '../middleware/auth'
import { actorFromContext } from './core'

const ProductionQueueQueryDTOSchema = z.extend(PaginationParamsDTOSchema, {
  outletId: z.optional(z.uuid()),
})

function resolveProductionRepository(
  c: Context<ApiEnv>,
  injected?: ProductionRepository,
): ProductionRepository | null {
  if (injected) return injected
  const database = c.get('getDatabase')?.()
  if (!database) return null
  return createDrizzleProductionRepository(database.db)
}

function activeMembershipRole(
  principal: MeResponseDTO | null | undefined,
  organizationId: string,
): RoleDTO | null {
  return (
    principal?.memberships.find((membership) => membership.organizationId === organizationId)
      ?.role ?? null
  )
}

export type ProductionRoutesOptions = {
  repository?: ProductionRepository
}

/** Workshop production routes: queue, QR/order lookup, and stage checklist. */
export function createProductionRoutes(options?: ProductionRoutesOptions) {
  const routes = new Hono<ApiEnv>()

  const requireProductionAccess = () =>
    requireOrganizationRole(['owner', 'admin', 'workshop', 'cashier'], {
      forbiddenMessage: 'Anda tidak memiliki izin akses produksi',
    })

  const requireProductionWrite = () =>
    requireOrganizationRole(['owner', 'admin', 'workshop'], {
      forbiddenMessage: 'Anda tidak memiliki izin mengubah tahapan produksi',
    })

  routes.get('/production/queue', requireProductionAccess(), async (c) => {
    const organizationId = c.req.param('organizationId')!
    const role = activeMembershipRole(c.get('principal'), organizationId)
    if (!canRunProduction(role) && role !== 'cashier') {
      return c.json(errorBody('forbidden', 'Anda tidak memiliki izin akses produksi'), 403)
    }

    const parsed = ProductionQueueQueryDTOSchema.safeParse(c.req.query())
    if (!parsed.success) {
      return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
    }

    const repository = resolveProductionRepository(c, options?.repository)
    if (!repository) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    const page = await repository.listQueue({
      organizationId,
      params: parsed.data,
    })
    return c.json(page)
  })

  routes.get('/production/lookup', requireProductionAccess(), async (c) => {
    const organizationId = c.req.param('organizationId')!
    const parsed = ProductionLookupParamsDTOSchema.safeParse(c.req.query())
    if (!parsed.success) {
      return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
    }

    const repository = resolveProductionRepository(c, options?.repository)
    if (!repository) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    const result = await repository.lookupOrder({
      organizationId,
      qrOrOrderNumber: parsed.data.qrOrOrderNumber,
      outletId: parsed.data.outletId,
    })
    if (!result) {
      return c.json(errorBody('not_found', 'Order produksi tidak ditemukan'), 404)
    }
    return c.json(result)
  })

  routes.post('/production/stages', requireProductionWrite(), async (c) => {
    const organizationId = c.req.param('organizationId')!
    const rawBody = await c.req.json().catch(() => null)
    const parsed = ProductionCheckInputDTOSchema.safeParse(rawBody)
    if (!parsed.success) {
      return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
    }

    const repository = resolveProductionRepository(c, options?.repository)
    if (!repository) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    try {
      const result = await repository.completeStage({
        organizationId,
        payload: parsed.data,
        actor: actorFromContext(c),
      })
      return c.json(result)
    } catch (error) {
      if (error instanceof RepositoryError) {
        const status = error.code === 'not_found' ? 404 : 409
        return c.json(errorBody(error.code, error.message), status)
      }
      throw error
    }
  })

  return routes
}

export const productionRoutes = createProductionRoutes()

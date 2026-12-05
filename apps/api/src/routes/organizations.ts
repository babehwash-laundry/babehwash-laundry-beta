import {
  CreateOrganizationInputSchema,
  CreateOrganizationResponseSchema,
} from '@babehwash-laundry-beta/shared/contracts'
import { Hono } from 'hono'
import { z } from 'zod/v4-mini'
import { invalidatePrincipalCache } from '../auth/jwt'
import type { ApiEnv } from '../env'
import { RepositoryError, errorBody, formatZodError } from '../http/errors'
import { requirePrincipal } from '../middleware/auth'
import { OrganizationError } from '../repositories/organizations/types'
import { actorFromContext } from './core'

/** Top-level `/organizations` routes that do not require an existing organization membership. */
export const organizationRootRoutes = new Hono<ApiEnv>()

organizationRootRoutes.post('/', requirePrincipal(), async (c) => {
  const principal = c.get('principal')
  if (!principal) {
    return c.json(errorBody('unauthorized', 'Token tidak sah'), 401)
  }

  const repository = c.var.repository
  if (!repository) {
    return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
  }

  const rawBody = await c.req.json().catch(() => null)
  const parsed = CreateOrganizationInputSchema.safeParse(rawBody)
  if (!parsed.success) {
    return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
  }

  try {
    const created = await repository.createOrganization({
      userId: principal.user.id,
      email: principal.user.email,
      fullName: principal.user.fullName,
      input: parsed.data,
      actor: actorFromContext(c),
    })

    const validated = CreateOrganizationResponseSchema.safeParse(created)
    if (!validated.success) {
      return c.json(errorBody('internal_error', 'Respons API tidak sesuai kontrak'), 500)
    }

    invalidatePrincipalCache(principal.user.id)
    return c.json(validated.data, 201)
  } catch (error) {
    if (error instanceof OrganizationError) {
      return c.json(errorBody(error.code, error.message), error.status)
    }
    if (error instanceof RepositoryError) {
      const status = error.code === 'not_found' ? 404 : 409
      return c.json(errorBody(error.code, error.message), status)
    }
    throw error
  }
})

/** Organization-scoped `/organizations/:organizationId/switch` route for active tenant switching. */
export const organizationSwitchRoutes = new Hono<ApiEnv>()

organizationSwitchRoutes.post('/switch', async (c) => {
  const organizationId = c.req.param('organizationId')
  if (!z.uuid().safeParse(organizationId).success || !organizationId) {
    return c.json(errorBody('validation_error', 'organizationId: uuid tidak valid'), 400)
  }

  const principal = c.get('principal')
  if (!principal) {
    return c.json(errorBody('unauthorized', 'Token tidak sah'), 401)
  }

  const repository = c.var.repository
  if (!repository) {
    return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
  }

  try {
    const result = await repository.setActiveOrganization({
      userId: principal.user.id,
      organizationId,
      actor: actorFromContext(c),
    })

    invalidatePrincipalCache(principal.user.id)
    return c.json({ activeOrganizationId: result.activeOrganizationId }, 200)
  } catch (error) {
    if (error instanceof OrganizationError) {
      return c.json(errorBody(error.code, error.message), error.status)
    }
    if (error instanceof RepositoryError) {
      const status = error.code === 'not_found' ? 404 : 409
      return c.json(errorBody(error.code, error.message), status)
    }
    throw error
  }
})

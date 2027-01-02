import {
  RunWorkspaceSeedStepResponseSchema,
  WorkspaceSeedStepIdSchema,
  WorkspaceSetupStatusSchema,
} from '@babehwash-laundry-beta/shared/contracts'
import { Hono } from 'hono'
import { z } from 'zod/v4-mini'
import type { ApiEnv } from '../env'
import { RepositoryError, errorBody, formatZodError } from '../http/errors'
import { requireOrganizationRole } from '../middleware/auth'
import { actorFromContext } from './core'

const requireSetupRunner = requireOrganizationRole(['owner', 'admin'], {
  readOnlyAllowed: false,
  forbiddenMessage: 'Hanya owner/admin yang dapat menjalankan penyiapan awal organisasi',
})

/** Organization-scoped workspace setup routes mounted under `/organizations/:organizationId/setup`. */
export const setupRoutes = new Hono<ApiEnv>()

setupRoutes.get('/', async (c) => {
  const organizationId = c.req.param('organizationId')
  if (!z.uuid().safeParse(organizationId).success || !organizationId) {
    return c.json(errorBody('validation_error', 'organizationId: uuid tidak valid'), 400)
  }

  const repository = c.var.repository
  if (!repository) {
    return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
  }

  try {
    const status = await repository.getOrganizationSetupStatus(organizationId)
    const validated = WorkspaceSetupStatusSchema.safeParse(status)
    if (!validated.success) {
      return c.json(errorBody('internal_error', 'Respons API tidak sesuai kontrak'), 500)
    }
    return c.json(validated.data, 200)
  } catch (error) {
    if (error instanceof RepositoryError) {
      return c.json(errorBody(error.code, error.message), error.code === 'not_found' ? 404 : 409)
    }
    throw error
  }
})

setupRoutes.post('/steps/:stepId', requireSetupRunner, async (c) => {
  const organizationId = c.req.param('organizationId')
  if (!z.uuid().safeParse(organizationId).success || !organizationId) {
    return c.json(errorBody('validation_error', 'organizationId: uuid tidak valid'), 400)
  }

  const parsedStep = WorkspaceSeedStepIdSchema.safeParse(c.req.param('stepId'))
  if (!parsedStep.success) {
    return c.json(errorBody('validation_error', formatZodError(parsedStep.error)), 400)
  }

  const repository = c.var.repository
  if (!repository) {
    return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
  }

  try {
    const result = await repository.runOrganizationSetupStep({
      organizationId,
      stepId: parsedStep.data,
      actor: actorFromContext(c),
    })
    const validated = RunWorkspaceSeedStepResponseSchema.safeParse(result)
    if (!validated.success) {
      return c.json(errorBody('internal_error', 'Respons API tidak sesuai kontrak'), 500)
    }
    return c.json(validated.data, 200)
  } catch (error) {
    if (error instanceof RepositoryError) {
      return c.json(errorBody(error.code, error.message), error.code === 'not_found' ? 404 : 409)
    }
    throw error
  }
})

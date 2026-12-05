import {
  AcceptInvitationInputSchema,
  AcceptInvitationResponseSchema,
  CreateInvitationInputSchema,
  CreateInvitationResponseSchema,
  InvitationListResponseSchema,
} from '@babehwash-laundry-beta/shared/contracts'
import { Hono } from 'hono'
import { z } from 'zod/v4-mini'
import { invalidatePrincipalCache } from '../auth/jwt'
import type { ApiEnv } from '../env'
import { RepositoryError, errorBody, formatZodError } from '../http/errors'
import { requireOrganizationRole, requirePrincipal } from '../middleware/auth'
import { hashInvitationToken } from '../repositories/invitations/token'
import { InvitationError } from '../repositories/invitations/types'
import { actorFromContext } from './core'

const requireInvitationManager = requireOrganizationRole(['owner', 'admin'], {
  forbiddenMessage: 'Hanya owner atau admin yang dapat mengundang anggota',
})

/** Organization-scoped invitation routes mounted under `/organizations/:organizationId/invitations`. */
export const organizationInvitationsRoutes = new Hono<ApiEnv>()

organizationInvitationsRoutes.post('/', requireInvitationManager, async (c) => {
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

  const rawBody = await c.req.json().catch(() => null)
  const parsed = CreateInvitationInputSchema.safeParse(rawBody)
  if (!parsed.success) {
    return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
  }

  try {
    const created = await repository.createInvitation({
      organizationId,
      invitedByUserId: principal.user.id,
      input: parsed.data,
      actor: actorFromContext(c),
    })

    const validated = CreateInvitationResponseSchema.safeParse(created)
    if (!validated.success) {
      return c.json(errorBody('internal_error', 'Respons API tidak sesuai kontrak'), 500)
    }

    return c.json(validated.data, 201)
  } catch (error) {
    if (error instanceof InvitationError) {
      return c.json(errorBody(error.code, error.message), error.status)
    }
    if (error instanceof RepositoryError) {
      const status = error.code === 'not_found' ? 404 : 409
      return c.json(errorBody(error.code, error.message), status)
    }
    throw error
  }
})

/** Authenticated user invitation routes (`GET /me/invitations` and `POST /invitations/accept`). */
export const userInvitationsRoutes = new Hono<ApiEnv>()

userInvitationsRoutes.get('/me/invitations', requirePrincipal(), async (c) => {
  const principal = c.get('principal')
  if (!principal) {
    return c.json(errorBody('unauthorized', 'Token tidak sah'), 401)
  }

  const repository = c.var.repository
  if (!repository) {
    return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
  }

  const items = await repository.listPendingInvitationsByEmail(principal.user.email)
  const validated = InvitationListResponseSchema.safeParse({ items })
  if (!validated.success) {
    return c.json(errorBody('internal_error', 'Respons API tidak sesuai kontrak'), 500)
  }

  return c.json(validated.data, 200)
})

userInvitationsRoutes.post('/invitations/accept', requirePrincipal(), async (c) => {
  const principal = c.get('principal')
  if (!principal) {
    return c.json(errorBody('unauthorized', 'Token tidak sah'), 401)
  }

  const repository = c.var.repository
  if (!repository) {
    return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
  }

  const rawBody = await c.req.json().catch(() => null)
  const parsed = AcceptInvitationInputSchema.safeParse(rawBody)
  if (!parsed.success) {
    return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
  }

  const tokenHash = parsed.data.token ? await hashInvitationToken(parsed.data.token) : undefined

  try {
    const accepted = await repository.acceptInvitation({
      userId: principal.user.id,
      email: principal.user.email,
      tokenHash,
      invitationId: parsed.data.invitationId,
      actor: actorFromContext(c),
    })

    const validated = AcceptInvitationResponseSchema.safeParse(accepted)
    if (!validated.success) {
      return c.json(errorBody('internal_error', 'Respons API tidak sesuai kontrak'), 500)
    }

    invalidatePrincipalCache(principal.user.id)
    return c.json(validated.data, 200)
  } catch (error) {
    if (error instanceof InvitationError) {
      return c.json(errorBody(error.code, error.message), error.status)
    }
    if (error instanceof RepositoryError) {
      const status = error.code === 'not_found' ? 404 : 409
      return c.json(errorBody(error.code, error.message), status)
    }
    throw error
  }
})

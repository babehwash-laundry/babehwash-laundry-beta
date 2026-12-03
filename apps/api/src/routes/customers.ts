import {
  CreateCustomerInputDTOSchema,
  PaginationParamsDTOSchema,
} from '@babehwash-laundry-beta/shared/contracts'
import { Hono, type Context } from 'hono'
import { z } from 'zod/v4-mini'
import type { ApiEnv } from '../env'
import { errorBody, formatZodError } from '../http/errors'
import { requireOrganizationRole } from '../middleware/auth'
import { createDrizzleCustomersRepository } from '../repositories/customers/createDrizzleCustomersRepository'
import { DomainError, type CustomersRepository } from '../repositories/customers/types'
import { actorFromContext } from './core'

const UpdateCustomerInputDTOSchema = z
  .object({
    outletId: z.optional(z.nullable(z.uuid())),
    fullName: z.optional(z.string().check(z.trim(), z.minLength(1), z.maxLength(120))),
    whatsappNumber: z.optional(
      z
        .string()
        .check(
          z.trim(),
          z.minLength(8),
          z.maxLength(20),
          z.regex(/^[0-9+]+$/, { error: 'Nomor WhatsApp hanya boleh angka dan +' }),
        ),
    ),
    address: z.optional(z.nullable(z.string().check(z.trim(), z.maxLength(500)))),
    notes: z.optional(z.nullable(z.string().check(z.trim(), z.maxLength(1000)))),
  })
  .check(
    z.refine((value) => Object.values(value).some((field) => field !== undefined), {
      error: 'minimal satu field',
    }),
  )

const CustomerListParamsDTOSchema = z.extend(PaginationParamsDTOSchema, {
  outletId: z.optional(z.uuid()),
})

export type CustomersRoutesOptions = {
  repository?: CustomersRepository
}

function resolveCustomersRepository(
  c: Context<ApiEnv>,
  injected?: CustomersRepository,
): CustomersRepository | null {
  if (injected) return injected
  const database = c.get('getDatabase')?.()
  if (!database) return null
  return createDrizzleCustomersRepository(database.db)
}

function domainErrorResponse(c: Context<ApiEnv>, error: DomainError) {
  const status =
    error.code === 'not_found'
      ? 404
      : error.code === 'forbidden'
        ? 403
        : error.code === 'conflict'
          ? 409
          : 400
  return c.json(errorBody(error.code, error.message), status)
}

const requireCustomerWrite = () =>
  requireOrganizationRole(['owner', 'admin', 'cashier'], {
    forbiddenMessage: 'Anda tidak memiliki izin mengelola pelanggan',
  })

/** Customer directory routes under `/organizations/:organizationId/customers`. */
export function createCustomersRoutes(options?: CustomersRoutesOptions) {
  const routes = new Hono<ApiEnv>()

  routes.get('/customers', async (c) => {
    const organizationId = c.req.param('organizationId')!
    const parsed = CustomerListParamsDTOSchema.safeParse(c.req.query())
    if (!parsed.success) {
      return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
    }

    const repository = resolveCustomersRepository(c, options?.repository)
    if (!repository) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    try {
      const page = await repository.listCustomers(organizationId, parsed.data)
      return c.json(page)
    } catch (error) {
      if (error instanceof DomainError) return domainErrorResponse(c, error)
      throw error
    }
  })

  routes.post('/customers', requireCustomerWrite(), async (c) => {
    const organizationId = c.req.param('organizationId')!
    const rawBody = await c.req.json().catch(() => null)
    const parsed = CreateCustomerInputDTOSchema.safeParse(rawBody)
    if (!parsed.success) {
      return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
    }

    const repository = resolveCustomersRepository(c, options?.repository)
    if (!repository) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    try {
      const customer = await repository.createCustomer(
        organizationId,
        parsed.data,
        actorFromContext(c),
      )
      return c.json(customer, 201)
    } catch (error) {
      if (error instanceof DomainError) return domainErrorResponse(c, error)
      throw error
    }
  })

  routes.get('/customers/:customerId', async (c) => {
    const organizationId = c.req.param('organizationId')!
    const customerId = c.req.param('customerId')
    if (!z.uuid().safeParse(customerId).success) {
      return c.json(errorBody('validation_error', 'customerId: uuid tidak valid'), 400)
    }

    const repository = resolveCustomersRepository(c, options?.repository)
    if (!repository) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    try {
      const customer = await repository.getCustomer(organizationId, customerId)
      if (!customer) {
        return c.json(errorBody('not_found', 'Pelanggan tidak ditemukan'), 404)
      }
      return c.json(customer)
    } catch (error) {
      if (error instanceof DomainError) return domainErrorResponse(c, error)
      throw error
    }
  })

  routes.patch('/customers/:customerId', requireCustomerWrite(), async (c) => {
    const organizationId = c.req.param('organizationId')!
    const customerId = c.req.param('customerId')
    if (!z.uuid().safeParse(customerId).success) {
      return c.json(errorBody('validation_error', 'customerId: uuid tidak valid'), 400)
    }

    const rawBody = await c.req.json().catch(() => null)
    const parsed = UpdateCustomerInputDTOSchema.safeParse(rawBody)
    if (!parsed.success) {
      return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
    }

    const repository = resolveCustomersRepository(c, options?.repository)
    if (!repository) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    try {
      const updated = await repository.updateCustomer(
        organizationId,
        customerId,
        parsed.data,
        actorFromContext(c),
      )
      if (!updated) {
        return c.json(errorBody('not_found', 'Pelanggan tidak ditemukan'), 404)
      }
      return c.json(updated)
    } catch (error) {
      if (error instanceof DomainError) return domainErrorResponse(c, error)
      throw error
    }
  })

  routes.delete('/customers/:customerId', requireCustomerWrite(), async (c) => {
    const organizationId = c.req.param('organizationId')!
    const customerId = c.req.param('customerId')
    if (!z.uuid().safeParse(customerId).success) {
      return c.json(errorBody('validation_error', 'customerId: uuid tidak valid'), 400)
    }

    const repository = resolveCustomersRepository(c, options?.repository)
    if (!repository) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    try {
      const result = await repository.deleteCustomer(
        organizationId,
        customerId,
        actorFromContext(c),
      )
      if (result === 'missing') {
        return c.json(errorBody('not_found', 'Pelanggan tidak ditemukan'), 404)
      }
      if (result === 'conflict') {
        return c.json(errorBody('conflict', 'Pelanggan masih dipakai transaksi'), 409)
      }
      return c.json({ ok: true })
    } catch (error) {
      if (error instanceof DomainError) return domainErrorResponse(c, error)
      throw error
    }
  })

  routes.get('/customers/:customerId/orders', async (c) => {
    const organizationId = c.req.param('organizationId')!
    const customerId = c.req.param('customerId')
    if (!z.uuid().safeParse(customerId).success) {
      return c.json(errorBody('validation_error', 'customerId: uuid tidak valid'), 400)
    }

    const parsed = PaginationParamsDTOSchema.safeParse(c.req.query())
    if (!parsed.success) {
      return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
    }

    const repository = resolveCustomersRepository(c, options?.repository)
    if (!repository) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    try {
      const page = await repository.listCustomerOrders(organizationId, customerId, parsed.data)
      return c.json(page)
    } catch (error) {
      if (error instanceof DomainError) return domainErrorResponse(c, error)
      throw error
    }
  })

  return routes
}

export const customersRoutes = createCustomersRoutes()

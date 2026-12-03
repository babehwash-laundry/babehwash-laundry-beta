import {
  CreateInventoryItemInputDTOSchema,
  InventoryAdjustmentInputDTOSchema,
  PaginationParamsDTOSchema,
  UpsertServiceInventoryUsageInputDTOSchema,
} from '@babehwash-laundry-beta/shared/contracts'
import { Hono, type Context } from 'hono'
import { z } from 'zod/v4-mini'
import type { Database } from '../db/client'
import type { ApiEnv } from '../env'
import { RepositoryError, errorBody, formatZodError } from '../http/errors'
import { requireOrganizationRole } from '../middleware/auth'
import { applyInventoryAdjustment } from '../repositories/inventory/adjustments'
import {
  createInventoryItem,
  findInventoryItemById,
  findInventoryItemList,
  softDeleteInventoryItem,
  updateInventoryItem,
} from '../repositories/inventory/items'
import { findInventoryMovementList } from '../repositories/inventory/movements'
import {
  deleteServiceInventoryUsage,
  findServiceInventoryUsageList,
  upsertServiceInventoryUsage,
} from '../repositories/inventory/usages'
import { actorFromContext } from './core'

const requireCoreDataWrite = requireOrganizationRole(['owner', 'admin'], {
  readOnlyAllowed: true,
  forbiddenMessage: 'Hanya owner/admin yang dapat mengubah inventori',
})

const UpdateInventoryItemInputDTOSchema = z
  .object({
    name: z.optional(z.string().check(z.trim(), z.minLength(1), z.maxLength(120))),
    sku: z.optional(z.string().check(z.trim(), z.minLength(1), z.maxLength(64))),
    unit: z.optional(z.string().check(z.trim(), z.minLength(1), z.maxLength(32))),
    minStockQty: z.optional(z.number().check(z.minimum(0))),
    isActive: z.optional(z.boolean()),
  })
  .check(
    z.refine((value) => Object.values(value).some((fieldValue) => fieldValue !== undefined), {
      error: 'minimal satu field',
    }),
  )

function requireDb(c: Context<ApiEnv>): Database | Response {
  const database = c.get('getDatabase')?.()
  if (!database) {
    return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
  }
  return database.db
}

function handleRepositoryError(c: Context<ApiEnv>, error: unknown) {
  if (error instanceof RepositoryError) {
    const status = error.code === 'conflict' ? 409 : error.code === 'not_found' ? 404 : 400
    return c.json(errorBody(error.code, error.message), status)
  }
  throw error
}

export const inventoryRoutes = new Hono<ApiEnv>()

inventoryRoutes.use('*', requireCoreDataWrite)

inventoryRoutes.get('/items', async (c) => {
  const dbOrError = requireDb(c)
  if (dbOrError instanceof Response) return dbOrError
  const organizationId = c.req.param('organizationId')!
  const parsed = PaginationParamsDTOSchema.safeParse(c.req.query())
  if (!parsed.success) {
    return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
  }
  const outletIdRaw = c.req.query('outletId')
  let outletId: string | undefined
  if (outletIdRaw) {
    if (!z.uuid().safeParse(outletIdRaw).success) {
      return c.json(errorBody('validation_error', 'outletId: uuid tidak valid'), 400)
    }
    outletId = outletIdRaw
  }
  const page = await findInventoryItemList({
    db: dbOrError,
    organizationId,
    query: parsed.data,
    outletId,
  })
  return c.json(page)
})

inventoryRoutes.get('/items/:inventoryItemId', async (c) => {
  const dbOrError = requireDb(c)
  if (dbOrError instanceof Response) return dbOrError
  const organizationId = c.req.param('organizationId')!
  const inventoryItemId = c.req.param('inventoryItemId')
  if (!z.uuid().safeParse(inventoryItemId).success) {
    return c.json(errorBody('validation_error', 'inventoryItemId: uuid tidak valid'), 400)
  }
  const item = await findInventoryItemById({
    db: dbOrError,
    organizationId,
    inventoryItemId,
  })
  if (!item) return c.json(errorBody('not_found', 'Item inventori tidak ditemukan'), 404)
  return c.json(item)
})

inventoryRoutes.post('/items', async (c) => {
  const dbOrError = requireDb(c)
  if (dbOrError instanceof Response) return dbOrError
  const organizationId = c.req.param('organizationId')!
  const rawBody = await c.req.json().catch(() => null)
  const parsed = CreateInventoryItemInputDTOSchema.safeParse(rawBody)
  if (!parsed.success) {
    return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
  }
  try {
    const created = await createInventoryItem({
      db: dbOrError,
      organizationId,
      input: parsed.data,
      actor: actorFromContext(c),
    })
    return c.json(created, 201)
  } catch (error) {
    return handleRepositoryError(c, error)
  }
})

inventoryRoutes.patch('/items/:inventoryItemId', async (c) => {
  const dbOrError = requireDb(c)
  if (dbOrError instanceof Response) return dbOrError
  const organizationId = c.req.param('organizationId')!
  const inventoryItemId = c.req.param('inventoryItemId')
  if (!z.uuid().safeParse(inventoryItemId).success) {
    return c.json(errorBody('validation_error', 'inventoryItemId: uuid tidak valid'), 400)
  }
  const rawBody = await c.req.json().catch(() => null)
  const parsed = UpdateInventoryItemInputDTOSchema.safeParse(rawBody)
  if (!parsed.success) {
    return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
  }
  try {
    const updated = await updateInventoryItem({
      db: dbOrError,
      organizationId,
      inventoryItemId,
      input: parsed.data,
      actor: actorFromContext(c),
    })
    if (!updated) return c.json(errorBody('not_found', 'Item inventori tidak ditemukan'), 404)
    return c.json(updated)
  } catch (error) {
    return handleRepositoryError(c, error)
  }
})

inventoryRoutes.delete('/items/:inventoryItemId', async (c) => {
  const dbOrError = requireDb(c)
  if (dbOrError instanceof Response) return dbOrError
  const organizationId = c.req.param('organizationId')!
  const inventoryItemId = c.req.param('inventoryItemId')
  if (!z.uuid().safeParse(inventoryItemId).success) {
    return c.json(errorBody('validation_error', 'inventoryItemId: uuid tidak valid'), 400)
  }
  const result = await softDeleteInventoryItem({
    db: dbOrError,
    organizationId,
    inventoryItemId,
    actor: actorFromContext(c),
  })
  if (result === 'missing') {
    return c.json(errorBody('not_found', 'Item inventori tidak ditemukan'), 404)
  }
  return c.json({ ok: true })
})

inventoryRoutes.get('/usages', async (c) => {
  const dbOrError = requireDb(c)
  if (dbOrError instanceof Response) return dbOrError
  const organizationId = c.req.param('organizationId')!
  const parsed = PaginationParamsDTOSchema.safeParse(c.req.query())
  if (!parsed.success) {
    return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
  }
  const serviceIdRaw = c.req.query('serviceId')
  let serviceId: string | undefined
  if (serviceIdRaw) {
    if (!z.uuid().safeParse(serviceIdRaw).success) {
      return c.json(errorBody('validation_error', 'serviceId: uuid tidak valid'), 400)
    }
    serviceId = serviceIdRaw
  }
  const page = await findServiceInventoryUsageList({
    db: dbOrError,
    organizationId,
    query: parsed.data,
    serviceId,
  })
  return c.json(page)
})

inventoryRoutes.put('/usages', async (c) => {
  const dbOrError = requireDb(c)
  if (dbOrError instanceof Response) return dbOrError
  const organizationId = c.req.param('organizationId')!
  const rawBody = await c.req.json().catch(() => null)
  const parsed = UpsertServiceInventoryUsageInputDTOSchema.safeParse(rawBody)
  if (!parsed.success) {
    return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
  }
  try {
    const usage = await upsertServiceInventoryUsage({
      db: dbOrError,
      organizationId,
      input: parsed.data,
      actor: actorFromContext(c),
    })
    return c.json(usage)
  } catch (error) {
    return handleRepositoryError(c, error)
  }
})

inventoryRoutes.delete('/usages/:usageId', async (c) => {
  const dbOrError = requireDb(c)
  if (dbOrError instanceof Response) return dbOrError
  const organizationId = c.req.param('organizationId')!
  const usageId = c.req.param('usageId')
  if (!z.uuid().safeParse(usageId).success) {
    return c.json(errorBody('validation_error', 'usageId: uuid tidak valid'), 400)
  }
  const result = await deleteServiceInventoryUsage({
    db: dbOrError,
    organizationId,
    usageId,
    actor: actorFromContext(c),
  })
  if (result === 'missing') {
    return c.json(errorBody('not_found', 'Resep inventori tidak ditemukan'), 404)
  }
  return c.json({ ok: true })
})

inventoryRoutes.post('/adjustments', async (c) => {
  const dbOrError = requireDb(c)
  if (dbOrError instanceof Response) return dbOrError
  const organizationId = c.req.param('organizationId')!
  const rawBody = await c.req.json().catch(() => null)
  const parsed = InventoryAdjustmentInputDTOSchema.safeParse(rawBody)
  if (!parsed.success) {
    return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
  }
  try {
    const result = await applyInventoryAdjustment({
      db: dbOrError,
      organizationId,
      input: parsed.data,
      actor: actorFromContext(c),
    })
    return c.json(result)
  } catch (error) {
    return handleRepositoryError(c, error)
  }
})

inventoryRoutes.get('/movements', async (c) => {
  const dbOrError = requireDb(c)
  if (dbOrError instanceof Response) return dbOrError
  const organizationId = c.req.param('organizationId')!
  const parsed = PaginationParamsDTOSchema.safeParse(c.req.query())
  if (!parsed.success) {
    return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
  }
  const outletIdRaw = c.req.query('outletId')
  const inventoryItemIdRaw = c.req.query('inventoryItemId')
  let outletId: string | undefined
  let inventoryItemId: string | undefined
  if (outletIdRaw) {
    if (!z.uuid().safeParse(outletIdRaw).success) {
      return c.json(errorBody('validation_error', 'outletId: uuid tidak valid'), 400)
    }
    outletId = outletIdRaw
  }
  if (inventoryItemIdRaw) {
    if (!z.uuid().safeParse(inventoryItemIdRaw).success) {
      return c.json(errorBody('validation_error', 'inventoryItemId: uuid tidak valid'), 400)
    }
    inventoryItemId = inventoryItemIdRaw
  }
  const page = await findInventoryMovementList({
    db: dbOrError,
    organizationId,
    query: parsed.data,
    outletId,
    inventoryItemId,
  })
  return c.json(page)
})

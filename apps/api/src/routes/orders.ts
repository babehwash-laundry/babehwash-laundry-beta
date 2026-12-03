import { canApproveVoid, canSubmitPosOrder } from '@babehwash-laundry-beta/shared/auth'
import {
  CreateOrderInputDTOSchema,
  OrderListParamsDTOSchema,
  OrderPaymentInputDTOSchema,
  RequestVoidInputDTOSchema,
} from '@babehwash-laundry-beta/shared/contracts'
import { Hono, type Context } from 'hono'
import { z } from 'zod/v4-mini'
import type { ApiEnv } from '../env'
import { errorBody, formatZodError } from '../http/errors'
import { requireOrganizationRole } from '../middleware/auth'
import { DomainError } from '../repositories/customers/types'
import { createDrizzleOrdersRepository } from '../repositories/orders/createDrizzleOrdersRepository'
import type { OrdersRepository } from '../repositories/orders/types'
import { createAttachmentObjectKey, resolveAttachmentStorage } from '../storage/r2'
import { AttachmentValidationError, prepareAttachmentPayload } from '../storage/webp'
import { actorFromContext } from './core'

export type OrdersRoutesOptions = {
  repository?: OrdersRepository
}

function resolveOrdersRepository(
  c: Context<ApiEnv>,
  injected?: OrdersRepository,
): OrdersRepository | null {
  if (injected) return injected
  const database = c.get('getDatabase')?.()
  if (!database) return null
  return createDrizzleOrdersRepository(database.db)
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

const requirePosWrite = () =>
  requireOrganizationRole(['owner', 'admin', 'cashier'], {
    forbiddenMessage: 'Anda tidak memiliki izin mengelola order POS',
  })

const requireVoidApproval = () =>
  requireOrganizationRole(['owner', 'admin'], {
    forbiddenMessage: 'Hanya owner/admin yang dapat menyetujui atau menolak void',
  })

const OrderSummaryQueryDTOSchema = z.object({
  outletId: z.optional(z.uuid()),
})

/** POS order routes under `/organizations/:organizationId/orders`. */
export function createOrdersRoutes(options?: OrdersRoutesOptions) {
  const routes = new Hono<ApiEnv>()

  routes.get('/orders/summary', async (c) => {
    const organizationId = c.req.param('organizationId')!
    const parsed = OrderSummaryQueryDTOSchema.safeParse(c.req.query())
    if (!parsed.success) {
      return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
    }

    const repository = resolveOrdersRepository(c, options?.repository)
    if (!repository) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    try {
      const summary = await repository.getOrderSummary(organizationId, parsed.data)
      return c.json(summary)
    } catch (error) {
      if (error instanceof DomainError) return domainErrorResponse(c, error)
      throw error
    }
  })

  routes.get('/orders', async (c) => {
    const organizationId = c.req.param('organizationId')!
    const parsed = OrderListParamsDTOSchema.safeParse(c.req.query())
    if (!parsed.success) {
      return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
    }

    const repository = resolveOrdersRepository(c, options?.repository)
    if (!repository) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    try {
      const page = await repository.listOrders(organizationId, parsed.data)
      return c.json(page)
    } catch (error) {
      if (error instanceof DomainError) return domainErrorResponse(c, error)
      throw error
    }
  })

  routes.post('/orders', requirePosWrite(), async (c) => {
    const organizationId = c.req.param('organizationId')!
    const role = c.get('organizationRole')
    if (!canSubmitPosOrder(role)) {
      return c.json(errorBody('forbidden', 'Anda tidak memiliki izin untuk aksi ini'), 403)
    }

    const rawBody = await c.req.json().catch(() => null)
    const parsed = CreateOrderInputDTOSchema.safeParse(rawBody)
    if (!parsed.success) {
      return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
    }

    const repository = resolveOrdersRepository(c, options?.repository)
    if (!repository) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    try {
      const order = await repository.createOrder(organizationId, parsed.data, actorFromContext(c))
      return c.json(order, 201)
    } catch (error) {
      if (error instanceof DomainError) return domainErrorResponse(c, error)
      throw error
    }
  })

  routes.get('/orders/:orderId', async (c) => {
    const organizationId = c.req.param('organizationId')!
    const orderId = c.req.param('orderId')
    if (!z.uuid().safeParse(orderId).success) {
      return c.json(errorBody('validation_error', 'orderId: uuid tidak valid'), 400)
    }

    const repository = resolveOrdersRepository(c, options?.repository)
    if (!repository) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    try {
      const order = await repository.getOrder(organizationId, orderId)
      if (!order) return c.json(errorBody('not_found', 'Order tidak ditemukan'), 404)
      return c.json(order)
    } catch (error) {
      if (error instanceof DomainError) return domainErrorResponse(c, error)
      throw error
    }
  })

  routes.post('/orders/:orderId/payments', requirePosWrite(), async (c) => {
    const organizationId = c.req.param('organizationId')!
    const orderId = c.req.param('orderId')
    if (!z.uuid().safeParse(orderId).success) {
      return c.json(errorBody('validation_error', 'orderId: uuid tidak valid'), 400)
    }

    const rawBody = await c.req.json().catch(() => null)
    const parsed = OrderPaymentInputDTOSchema.safeParse(rawBody)
    if (!parsed.success) {
      return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
    }

    const repository = resolveOrdersRepository(c, options?.repository)
    if (!repository) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    try {
      const order = await repository.addPayment(
        organizationId,
        orderId,
        parsed.data,
        actorFromContext(c),
      )
      return c.json(order)
    } catch (error) {
      if (error instanceof DomainError) return domainErrorResponse(c, error)
      throw error
    }
  })

  routes.post('/orders/:orderId/items/:itemId/photo', requirePosWrite(), async (c) => {
    const organizationId = c.req.param('organizationId')!
    const orderId = c.req.param('orderId')
    const itemId = c.req.param('itemId')
    if (!z.uuid().safeParse(orderId).success) {
      return c.json(errorBody('validation_error', 'orderId: uuid tidak valid'), 400)
    }
    if (!z.uuid().safeParse(itemId).success) {
      return c.json(errorBody('validation_error', 'itemId: uuid tidak valid'), 400)
    }

    const storage = resolveAttachmentStorage(c.env, c.var.storage)
    if (!storage) {
      return c.json(errorBody('internal_error', 'Storage belum dikonfigurasi'), 503)
    }

    const repository = resolveOrdersRepository(c, options?.repository)
    if (!repository) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    const form = await c.req.parseBody()
    const file = form.file
    if (!file || !(file instanceof File)) {
      return c.json(errorBody('validation_error', 'File foto wajib diunggah'), 400)
    }

    try {
      const bytes = new Uint8Array(await file.arrayBuffer())
      const prepared = await prepareAttachmentPayload({
        fileName: file.name || 'item-photo.jpg',
        bytes,
        declaredMimeType: file.type,
        images: c.env?.IMAGES,
      })
      if (prepared.mimeType === 'application/pdf') {
        return c.json(errorBody('validation_error', 'Foto item harus berupa gambar'), 400)
      }

      const objectKey = createAttachmentObjectKey({
        organizationId,
        transactionId: orderId,
        mimeType: prepared.mimeType,
        attachmentId: itemId,
      })
      await storage.put(objectKey, prepared.bytes, { contentType: prepared.mimeType })

      const item = await repository.setItemPhoto(
        organizationId,
        orderId,
        itemId,
        objectKey,
        actorFromContext(c),
      )
      return c.json(item)
    } catch (error) {
      if (error instanceof AttachmentValidationError) {
        return c.json(errorBody(error.code, error.message), 400)
      }
      if (error instanceof DomainError) return domainErrorResponse(c, error)
      throw error
    }
  })

  routes.post('/orders/:orderId/request-void', requirePosWrite(), async (c) => {
    const organizationId = c.req.param('organizationId')!
    const orderId = c.req.param('orderId')
    if (!z.uuid().safeParse(orderId).success) {
      return c.json(errorBody('validation_error', 'orderId: uuid tidak valid'), 400)
    }

    const rawBody = await c.req.json().catch(() => null)
    const parsed = RequestVoidInputDTOSchema.safeParse(rawBody)
    if (!parsed.success) {
      return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
    }

    const repository = resolveOrdersRepository(c, options?.repository)
    if (!repository) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    try {
      const order = await repository.requestVoid(
        organizationId,
        orderId,
        parsed.data,
        actorFromContext(c),
      )
      return c.json(order)
    } catch (error) {
      if (error instanceof DomainError) return domainErrorResponse(c, error)
      throw error
    }
  })

  routes.post('/orders/:orderId/approve-void', requireVoidApproval(), async (c) => {
    const organizationId = c.req.param('organizationId')!
    const role = c.get('organizationRole')
    if (!canApproveVoid(role)) {
      return c.json(errorBody('forbidden', 'Hanya owner/admin yang dapat menyetujui void'), 403)
    }

    const orderId = c.req.param('orderId')
    if (!z.uuid().safeParse(orderId).success) {
      return c.json(errorBody('validation_error', 'orderId: uuid tidak valid'), 400)
    }

    const repository = resolveOrdersRepository(c, options?.repository)
    if (!repository) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    try {
      const order = await repository.approveVoid(organizationId, orderId, actorFromContext(c))
      return c.json(order)
    } catch (error) {
      if (error instanceof DomainError) return domainErrorResponse(c, error)
      throw error
    }
  })

  routes.post('/orders/:orderId/reject-void', requireVoidApproval(), async (c) => {
    const organizationId = c.req.param('organizationId')!
    const role = c.get('organizationRole')
    if (!canApproveVoid(role)) {
      return c.json(errorBody('forbidden', 'Hanya owner/admin yang dapat menolak void'), 403)
    }

    const orderId = c.req.param('orderId')
    if (!z.uuid().safeParse(orderId).success) {
      return c.json(errorBody('validation_error', 'orderId: uuid tidak valid'), 400)
    }

    const repository = resolveOrdersRepository(c, options?.repository)
    if (!repository) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    try {
      const order = await repository.rejectVoid(organizationId, orderId, actorFromContext(c))
      return c.json(order)
    } catch (error) {
      if (error instanceof DomainError) return domainErrorResponse(c, error)
      throw error
    }
  })

  return routes
}

/** Public digital receipt lookup. Mount at `/api/v1/public/receipts`. */
export function createPublicReceiptRoutes(options?: OrdersRoutesOptions) {
  const routes = new Hono<ApiEnv>()

  routes.get('/:token', async (c) => {
    const token = c.req.param('token')?.trim()
    if (!token || token.length < 8) {
      return c.json(errorBody('validation_error', 'Token nota tidak valid'), 400)
    }

    const repository = resolveOrdersRepository(c, options?.repository)
    if (!repository) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    try {
      const receipt = await repository.getPublicReceipt(token)
      if (!receipt) {
        return c.json(errorBody('not_found', 'Nota tidak ditemukan'), 404)
      }
      return c.json(receipt)
    } catch (error) {
      if (error instanceof DomainError) return domainErrorResponse(c, error)
      throw error
    }
  })

  return routes
}

export const ordersRoutes = createOrdersRoutes()
export const publicReceiptRoutes = createPublicReceiptRoutes()

import { canSubmitPosOrder } from '@babehwash-laundry-beta/shared/auth'
import { z } from 'zod/v4-mini'
import { Hono, type Context } from 'hono'
import type { ApiEnv } from '../env'
import { RepositoryError, errorBody, formatZodError } from '../http/errors'
import { requireOrganizationRole } from '../middleware/auth'
import { createNotificationLog } from '../repositories/notifications/createNotificationLog'
import { findNotificationLogListByOrder } from '../repositories/notifications/findNotificationLogListByOrder'
import { findOrderReceiptContext } from '../repositories/notifications/findOrderReceiptContext'
import { actorFromContext } from './core'
import {
  FonnteError,
  createFonnteClientFromEnv,
  formatReceiptMessage,
  normalizeWhatsAppNumber,
  sendWhatsAppMessage,
} from '../services/fonnte'

const SendWhatsAppBodySchema = z.object({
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
  message: z.optional(z.string().check(z.trim(), z.maxLength(2000))),
})

const sendWaRoles = requireOrganizationRole(['owner', 'admin', 'cashier'], {
  forbiddenMessage: 'Hanya kasir, admin, atau owner yang dapat mengirim nota WhatsApp',
})

const readNotificationRoles = requireOrganizationRole(['owner', 'admin', 'cashier', 'viewer'], {
  forbiddenMessage: 'Anda tidak memiliki izin melihat riwayat notifikasi',
})

function actorUserId(c: Context<ApiEnv>): string | null {
  return c.get('principal')?.user.id ?? null
}

function resolveDatabase(c: Context<ApiEnv>) {
  const database = c.get('getDatabase')?.()
  if (!database) {
    return null
  }
  return database.db
}

function parseOrderRouteIds(
  c: Context<ApiEnv>,
): { ok: true; organizationId: string; orderId: string } | { ok: false; response: Response } {
  const organizationId = c.req.param('organizationId')
  const orderId = c.req.param('id')
  if (!organizationId || !z.uuid().safeParse(organizationId).success) {
    return {
      ok: false,
      response: c.json(errorBody('validation_error', 'organizationId: uuid tidak valid'), 400),
    }
  }
  if (!orderId || !z.uuid().safeParse(orderId).success) {
    return {
      ok: false,
      response: c.json(errorBody('validation_error', 'id: uuid tidak valid'), 400),
    }
  }
  return { ok: true, organizationId, orderId }
}

async function sendAndLogReceiptWhatsApp(input: {
  c: Context<ApiEnv>
  db: NonNullable<ReturnType<typeof resolveDatabase>>
  organizationId: string
  orderId: string
  destination: string
  message: string
  payload: {
    channel: 'whatsapp'
    orderNumber: string
    messagePreview: string
  }
}): Promise<Response> {
  const { c, db, organizationId, orderId, destination, message, payload } = input
  const client = createFonnteClientFromEnv(c.env ?? {})

  try {
    const result = await sendWhatsAppMessage({ client, target: destination, message })
    const log = await createNotificationLog({
      db,
      input: {
        organizationId,
        orderId,
        channel: 'whatsapp',
        destination: result.target,
        payload,
        status: result.status,
        providerResponse: result.providerResponse,
        createdBy: actorUserId(c),
        actor: actorFromContext(c),
      },
    })

    if (!result.ok) {
      return c.json(
        {
          ...errorBody('fonnte_provider_error', 'Pengiriman WhatsApp gagal'),
          notification: log,
        },
        502,
      )
    }

    return c.json({ notification: log }, 201)
  } catch (error) {
    if (error instanceof FonnteError && error.code === 'fonnte_not_configured') {
      const log = await createNotificationLog({
        db,
        input: {
          organizationId,
          orderId,
          channel: 'whatsapp',
          destination,
          payload,
          status: 'failed',
          providerResponse: { error: error.message, code: error.code },
          createdBy: actorUserId(c),
          actor: actorFromContext(c),
        },
      })
      return c.json(
        {
          ...errorBody(error.code, error.message),
          notification: log,
        },
        503,
      )
    }
    if (error instanceof FonnteError && error.code === 'fonnte_invalid_target') {
      return c.json(errorBody(error.code, error.message), 400)
    }
    throw error
  }
}

/**
 * WhatsApp notification routes.
 * Mount under organization scope so `:organizationId` is available; Task 09 wires to `/api/v1`.
 * Paths mirror `POST/GET …/orders/:id/send-wa|notifications`.
 */
export const notificationRoutes = new Hono<ApiEnv>()

notificationRoutes.post('/orders/:id/send-wa', sendWaRoles, async (c) => {
  const ids = parseOrderRouteIds(c)
  if (!ids.ok) return ids.response
  const { organizationId, orderId } = ids

  const role = c.get('organizationRole')
  if (!canSubmitPosOrder(role)) {
    return c.json(errorBody('forbidden', 'Anda tidak memiliki izin mengirim nota WhatsApp'), 403)
  }

  const rawBody = await c.req.json().catch(() => ({}))
  const parsed = SendWhatsAppBodySchema.safeParse(rawBody ?? {})
  if (!parsed.success) {
    return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
  }

  const db = resolveDatabase(c)
  if (!db) {
    return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
  }

  let receipt
  try {
    receipt = await findOrderReceiptContext({ db, organizationId, orderId })
  } catch (error) {
    if (error instanceof RepositoryError && error.code === 'not_found') {
      return c.json(errorBody('not_found', error.message), 404)
    }
    throw error
  }

  const destinationRaw = parsed.data.whatsappNumber?.trim() || receipt.customerWhatsapp
  if (!destinationRaw) {
    return c.json(
      errorBody('validation_error', 'Nomor WhatsApp pelanggan tidak tersedia pada order ini'),
      400,
    )
  }

  let destination: string
  try {
    destination = normalizeWhatsAppNumber(destinationRaw)
  } catch (error) {
    if (error instanceof FonnteError) {
      return c.json(errorBody(error.code, error.message), 400)
    }
    throw error
  }

  const message =
    parsed.data.message?.trim() ||
    formatReceiptMessage({
      outletName: receipt.outletName,
      orderNumber: receipt.orderNumber,
      customerName: receipt.customerName,
      lines: receipt.lines,
      total: receipt.total,
      paidAmount: receipt.paidAmount,
      publicToken: receipt.publicToken,
      webOrigin: c.env?.WEB_ORIGIN,
    })

  const payload = {
    channel: 'whatsapp' as const,
    orderNumber: receipt.orderNumber,
    messagePreview: message.slice(0, 280),
  }

  return sendAndLogReceiptWhatsApp({
    c,
    db,
    organizationId,
    orderId,
    destination,
    message,
    payload,
  })
})

notificationRoutes.get('/orders/:id/notifications', readNotificationRoles, async (c) => {
  const ids = parseOrderRouteIds(c)
  if (!ids.ok) return ids.response
  const { organizationId, orderId } = ids

  const db = resolveDatabase(c)
  if (!db) {
    return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
  }

  try {
    await findOrderReceiptContext({ db, organizationId, orderId })
  } catch (error) {
    if (error instanceof RepositoryError && error.code === 'not_found') {
      return c.json(errorBody('not_found', error.message), 404)
    }
    throw error
  }

  const items = await findNotificationLogListByOrder({ db, organizationId, orderId })
  return c.json({ items })
})

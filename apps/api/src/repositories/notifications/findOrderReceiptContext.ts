import { and, eq, isNull } from 'drizzle-orm'
import type { Database } from '../../db/client'
import { orders } from '../../db/schema'
import { RepositoryError } from '../../http/errors'
import type { OrderReceiptContext } from './types'

/** Loads order + outlet + customer + lines needed to format a WhatsApp receipt message. */
export async function findOrderReceiptContext({
  db,
  organizationId,
  orderId,
}: {
  db: Database
  organizationId: string
  orderId: string
}): Promise<OrderReceiptContext> {
  const row = await db.query.orders.findFirst({
    where: and(
      eq(orders.id, orderId),
      eq(orders.organizationId, organizationId),
      isNull(orders.deletedAt),
    ),
    with: {
      outlet: {
        columns: { id: true, name: true },
      },
      customer: {
        columns: { fullName: true, whatsappNumber: true },
      },
      lines: {
        columns: {
          serviceName: true,
          quantity: true,
          pricingUnit: true,
          lineTotal: true,
          termsAndConditions: true,
        },
      },
    },
  })

  if (!row) {
    throw new RepositoryError('not_found', 'Order tidak ditemukan')
  }

  return {
    orderId: row.id,
    organizationId: row.organizationId,
    outletId: row.outletId,
    outletName: row.outlet?.name ?? 'Outlet',
    orderNumber: row.orderNumber,
    customerName: row.customer?.fullName ?? 'Pelanggan',
    customerWhatsapp: row.customer?.whatsappNumber ?? '',
    publicToken: row.publicToken,
    total: row.total,
    paidAmount: row.paidAmount,
    lines: (row.lines ?? []).map((line) => ({
      serviceName: line.serviceName,
      quantity: line.quantity,
      pricingUnit: line.pricingUnit,
      lineTotal: line.lineTotal,
      termsAndConditions: line.termsAndConditions ?? null,
    })),
    deletedAt: row.deletedAt instanceof Date ? row.deletedAt.toISOString() : row.deletedAt,
  }
}

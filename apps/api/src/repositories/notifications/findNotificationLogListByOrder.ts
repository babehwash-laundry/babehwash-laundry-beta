import type { NotificationStatusDTO } from '@babehwash-laundry-beta/shared/contracts'
import { and, desc, eq, isNull } from 'drizzle-orm'
import type { Database } from '../../db/client'
import { notificationLogs, orders } from '../../db/schema'
import type { NotificationLogDTO } from './types'

function toNotificationLogDTO(row: typeof notificationLogs.$inferSelect): NotificationLogDTO {
  return {
    id: row.id,
    organizationId: row.organizationId,
    orderId: row.orderId,
    channel: row.channel,
    destination: row.destination,
    payload: row.payload ?? null,
    status: row.status as NotificationStatusDTO,
    providerResponse: row.providerResponse ?? null,
    createdBy: row.createdBy,
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt),
  }
}

/** Lists notification attempts for an order within an organization (newest first). */
export async function findNotificationLogListByOrder({
  db,
  organizationId,
  orderId,
}: {
  db: Database
  organizationId: string
  orderId: string
}): Promise<NotificationLogDTO[]> {
  const order = await db.query.orders.findFirst({
    where: and(
      eq(orders.id, orderId),
      eq(orders.organizationId, organizationId),
      isNull(orders.deletedAt),
    ),
    columns: { id: true },
  })
  if (!order) return []

  const rowList = await db.query.notificationLogs.findMany({
    where: and(
      eq(notificationLogs.organizationId, organizationId),
      eq(notificationLogs.orderId, orderId),
    ),
    orderBy: [desc(notificationLogs.createdAt), desc(notificationLogs.id)],
  })

  return rowList.map(toNotificationLogDTO)
}

import type { NotificationStatusDTO } from '@babehwash-laundry-beta/shared/contracts'
import type { Database } from '../../db/client'
import { notificationLogs } from '../../db/schema'
import type { CreateNotificationLogInput, NotificationLogDTO } from './types'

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

/** Inserts a WhatsApp (or other channel) notification attempt into `notification_logs`. */
export async function createNotificationLog({
  db,
  input,
}: {
  db: Database
  input: CreateNotificationLogInput
}): Promise<NotificationLogDTO> {
  const insertedList = await db
    .insert(notificationLogs)
    .values({
      organizationId: input.organizationId,
      orderId: input.orderId ?? null,
      channel: input.channel ?? 'whatsapp',
      destination: input.destination,
      payload: input.payload ?? null,
      status: input.status,
      providerResponse: input.providerResponse ?? null,
      createdBy: input.createdBy ?? null,
    })
    .returning()

  const row = insertedList[0]
  if (!row) {
    throw new Error('notification_log insert returned no row')
  }
  return toNotificationLogDTO(row)
}

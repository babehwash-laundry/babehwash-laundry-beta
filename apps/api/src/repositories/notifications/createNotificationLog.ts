import type {
  AuditEntityTypeDTO,
  NotificationStatusDTO,
} from '@babehwash-laundry-beta/shared/contracts'
import type { Database } from '../../db/client'
import { writeAuditLog } from '../../db/repository-helpers'
import { notificationLogs } from '../../db/schema'
import type { CreateNotificationLogInput, NotificationLogDTO } from './types'

const auditEntity = 'notification_log' as AuditEntityTypeDTO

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
  return db.transaction(async (tx) => {
    const insertedList = await tx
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

    const dto = toNotificationLogDTO(row)
    await writeAuditLog({
      executor: tx,
      organizationId: input.organizationId,
      actor: input.actor,
      fallbackUserId: input.createdBy ?? null,
      action: 'create',
      entityType: auditEntity,
      entityId: dto.id,
      afterData: {
        id: dto.id,
        orderId: dto.orderId,
        channel: dto.channel,
        destination: dto.destination,
        status: dto.status,
      },
    })
    return dto
  })
}

import type { AuditEntityTypeDTO } from '@babehwash-laundry-beta/shared/contracts'
import { and, eq, isNull } from 'drizzle-orm'
import type { Database } from '../../db/client'
import { actorUserIdOf, writeAuditLog } from '../../db/repository-helpers'
import { outlets } from '../../db/schema'
import type { AuditActor, DeleteResult } from '../../db/types'
import { mapOutlet, outletSnapshot } from './mapOutlet'

/** Soft-deletes an outlet by setting deletedAt and records an audit log entry. */
export async function softDeleteOutlet({
  db,
  organizationId,
  outletId,
  actor,
}: {
  db: Database
  organizationId: string
  outletId: string
  actor?: AuditActor | undefined
}): Promise<DeleteResult> {
  const actorUserId = actorUserIdOf({ actor })

  return db.transaction(async (tx) => {
    const current = await tx.query.outlets.findFirst({
      where: and(
        eq(outlets.organizationId, organizationId),
        eq(outlets.id, outletId),
        isNull(outlets.deletedAt),
      ),
    })
    if (!current) return 'missing'

    const deletedList = await tx
      .update(outlets)
      .set({
        deletedAt: new Date(),
        isActive: false,
        updatedBy: actorUserId,
      })
      .where(and(eq(outlets.organizationId, organizationId), eq(outlets.id, outletId)))
      .returning({ id: outlets.id })
    if (!deletedList[0]) return 'missing'

    await writeAuditLog({
      executor: tx,
      organizationId,
      actor,
      action: 'delete',
      entityType: 'outlet' as AuditEntityTypeDTO,
      entityId: outletId,
      beforeData: outletSnapshot(mapOutlet(current)),
    })
    return 'deleted'
  })
}

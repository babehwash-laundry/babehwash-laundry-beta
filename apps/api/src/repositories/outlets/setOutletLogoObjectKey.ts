import type { OutletDTO } from '@babehwash-laundry-beta/shared/contracts'
import type { AuditEntityTypeDTO } from '@babehwash-laundry-beta/shared/contracts'
import { and, eq, isNull } from 'drizzle-orm'
import type { Database } from '../../db/client'
import { actorUserIdOf, writeAuditLog } from '../../db/repository-helpers'
import { outlets } from '../../db/schema'
import type { AuditActor } from '../../db/types'
import { mapOutlet, outletSnapshot } from './mapOutlet'

export type OutletLogoUpdateResult = {
  outlet: OutletDTO
  previousLogoObjectKey: string | null
}

/** Updates or clears an outlet logo R2 object key inside a locked transaction. */
export async function setOutletLogoObjectKey({
  db,
  organizationId,
  outletId,
  objectKey,
  actor,
}: {
  db: Database
  organizationId: string
  outletId: string
  objectKey: string | null
  actor?: AuditActor | undefined
}): Promise<OutletLogoUpdateResult | null> {
  const actorUserId = actorUserIdOf({ actor })

  return db.transaction(async (tx) => {
    const current = await tx.query.outlets.findFirst({
      where: and(
        eq(outlets.organizationId, organizationId),
        eq(outlets.id, outletId),
        isNull(outlets.deletedAt),
      ),
    })
    if (!current) return null

    const previousLogoObjectKey =
      current.logoObjectKey && current.logoObjectKey.trim().length > 0
        ? current.logoObjectKey
        : null
    const nextKey = objectKey && objectKey.trim().length > 0 ? objectKey.trim() : null

    const updatedList = await tx
      .update(outlets)
      .set({ logoObjectKey: nextKey, updatedBy: actorUserId })
      .where(and(eq(outlets.organizationId, organizationId), eq(outlets.id, outletId)))
      .returning()
    const row = updatedList[0]
    if (!row) return null

    const outlet = mapOutlet(row)
    await writeAuditLog({
      executor: tx,
      organizationId,
      actor,
      action: 'update',
      entityType: 'outlet' as AuditEntityTypeDTO,
      entityId: outletId,
      beforeData: outletSnapshot(mapOutlet(current)),
      afterData: outletSnapshot(outlet),
      metadata: { logoAction: nextKey ? 'upload' : 'delete' },
    })

    return { outlet, previousLogoObjectKey }
  })
}

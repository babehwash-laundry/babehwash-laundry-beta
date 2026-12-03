import type { OutletDTO } from '@babehwash-laundry-beta/shared/contracts'
import type { AuditEntityTypeDTO } from '@babehwash-laundry-beta/shared/contracts'
import { and, eq, isNull } from 'drizzle-orm'
import type { Database } from '../../db/client'
import {
  actorUserIdOf,
  throwIfConflictConstraint,
  writeAuditLog,
} from '../../db/repository-helpers'
import { outlets } from '../../db/schema'
import type { AuditActor } from '../../db/types'
import { mapOutlet, outletSnapshot } from './mapOutlet'

export type UpdateOutletInput = {
  name?: string
  code?: string
  address?: string | null
  phone?: string | null
  whatsappNumber?: string | null
  socialLinks?: Record<string, string> | null
  termsAndConditions?: string | null
  taxRateBps?: number
  serviceFee?: number
  isActive?: boolean
}

type OutletPatch = Partial<typeof outlets.$inferInsert>

/** Partially updates an outlet profile and records before/after audit snapshots. */
export async function updateOutlet({
  db,
  organizationId,
  outletId,
  input,
  actor,
}: {
  db: Database
  organizationId: string
  outletId: string
  input: UpdateOutletInput
  actor?: AuditActor | undefined
}): Promise<OutletDTO | null> {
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

    const patch: OutletPatch = { updatedBy: actorUserId }
    if (input.name !== undefined) patch.name = input.name.trim()
    if (input.code !== undefined) patch.code = input.code.trim()
    if (input.address !== undefined) patch.address = input.address?.trim() || null
    if (input.phone !== undefined) patch.phone = input.phone?.trim() || null
    if (input.whatsappNumber !== undefined) {
      patch.whatsappNumber = input.whatsappNumber?.trim() || null
    }
    if (input.socialLinks !== undefined) patch.socialLinks = input.socialLinks
    if (input.termsAndConditions !== undefined) {
      patch.termsAndConditions = input.termsAndConditions
    }
    if (input.taxRateBps !== undefined) patch.taxRateBps = input.taxRateBps
    if (input.serviceFee !== undefined) patch.serviceFee = input.serviceFee
    if (input.isActive !== undefined) patch.isActive = input.isActive

    try {
      const updatedList = await tx
        .update(outlets)
        .set(patch)
        .where(and(eq(outlets.organizationId, organizationId), eq(outlets.id, outletId)))
        .returning()
      const row = updatedList[0]
      if (!row) return null

      const updated = mapOutlet(row)
      await writeAuditLog({
        executor: tx,
        organizationId,
        actor,
        action: 'update',
        entityType: 'outlet' as AuditEntityTypeDTO,
        entityId: outletId,
        beforeData: outletSnapshot(mapOutlet(current)),
        afterData: outletSnapshot(updated),
      })
      return updated
    } catch (error) {
      return throwIfConflictConstraint({ error, message: 'Kode outlet sudah dipakai' })
    }
  })
}

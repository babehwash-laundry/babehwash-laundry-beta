import type { CreateOutletInputDTO, OutletDTO } from '@babehwash-laundry-beta/shared/contracts'
import type { AuditEntityTypeDTO } from '@babehwash-laundry-beta/shared/contracts'
import type { Database } from '../../db/client'
import {
  actorUserIdOf,
  throwIfConflictConstraint,
  writeAuditLog,
} from '../../db/repository-helpers'
import { outlets } from '../../db/schema'
import type { AuditActor } from '../../db/types'
import { RepositoryError } from '../../http/errors'
import { mapOutlet, outletSnapshot } from './mapOutlet'

/** Creates an outlet profile for an organization and writes an audit log entry. */
export async function createOutlet({
  db,
  organizationId,
  input,
  actor,
}: {
  db: Database
  organizationId: string
  input: CreateOutletInputDTO
  actor?: AuditActor | undefined
}): Promise<OutletDTO> {
  const actorUserId = actorUserIdOf({ actor })
  const code = input.code.trim()

  return db.transaction(async (tx) => {
    try {
      const insertedList = await tx
        .insert(outlets)
        .values({
          organizationId,
          name: input.name.trim(),
          code,
          address: input.address?.trim() || null,
          phone: input.phone?.trim() || null,
          whatsappNumber: input.whatsappNumber?.trim() || null,
          socialLinks: input.socialLinks ?? null,
          termsAndConditions: input.termsAndConditions ?? null,
          taxRateBps: input.taxRateBps ?? 0,
          serviceFee: input.serviceFee ?? 0,
          isActive: input.isActive ?? true,
          createdBy: actorUserId,
          updatedBy: actorUserId,
        })
        .returning()
      const row = insertedList[0]
      if (!row) throw new RepositoryError('conflict', 'Outlet gagal disimpan')

      const created = mapOutlet(row)
      await writeAuditLog({
        executor: tx,
        organizationId,
        actor,
        action: 'create',
        entityType: 'outlet' as AuditEntityTypeDTO,
        entityId: created.id,
        afterData: outletSnapshot(created),
      })
      return created
    } catch (error) {
      return throwIfConflictConstraint({ error, message: 'Kode outlet sudah dipakai' })
    }
  })
}

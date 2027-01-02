import type { WorkspaceSeedStepId } from '@babehwash-laundry-beta/shared/contracts'
import { actorUserIdOf, resolveAuditActor, type DbExecutor } from '../../db/repository-helpers'
import { auditLogs, vouchers } from '../../db/schema'
import { sanitizeAuditRecord, type AuditActor } from '../../db/types'
import { buildDefaultDiscountVouchers } from '../master/defaultVouchers'
import { mapVoucher } from '../master/mapMaster'

export type SeedHandlerResult = {
  seededCount: number
  codes?: string[]
}

export type SeedHandlerContext = {
  tx: DbExecutor
  organizationId: string
  actor?: AuditActor | undefined
}

export type WorkspaceSeedHandler = (ctx: SeedHandlerContext) => Promise<SeedHandlerResult>

async function seedDefaultDiscounts({
  tx,
  organizationId,
  actor,
}: SeedHandlerContext): Promise<SeedHandlerResult> {
  const createdBy = actorUserIdOf({ actor })
  const rows = buildDefaultDiscountVouchers({ organizationId, createdBy })
  const inserted = await tx.insert(vouchers).values(rows).returning()

  const resolvedActor = await resolveAuditActor({
    executor: tx,
    actor,
    fallbackUserId: createdBy,
  })

  await tx.insert(auditLogs).values(
    inserted.map((row) => ({
      organizationId,
      actorUserId: resolvedActor.userId,
      actorEmail: resolvedActor.email,
      actorFullName: resolvedActor.fullName,
      action: 'create' as const,
      entityType: 'voucher' as const,
      entityId: row.id,
      beforeData: null,
      afterData: sanitizeAuditRecord(mapVoucher(row)),
      metadata: {
        source: 'organization_onboarding_seed',
        step: 'discounts',
      },
    })),
  )

  return {
    seededCount: inserted.length,
    codes: inserted.map((row) => row.code),
  }
}

export const WORKSPACE_SEED_HANDLERS: Record<WorkspaceSeedStepId, WorkspaceSeedHandler> = {
  discounts: seedDefaultDiscounts,
}

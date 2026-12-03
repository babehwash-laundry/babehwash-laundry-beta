import type { OutletDTO } from '@babehwash-laundry-beta/shared/contracts'
import { and, eq, isNull } from 'drizzle-orm'
import type { Database } from '../../db/client'
import { outlets } from '../../db/schema'
import { mapOutlet } from './mapOutlet'

/** Finds a single active (non-deleted) outlet by id within an organization. */
export async function findOutletById({
  db,
  organizationId,
  outletId,
}: {
  db: Database
  organizationId: string
  outletId: string
}): Promise<OutletDTO | null> {
  const row = await db.query.outlets.findFirst({
    where: and(
      eq(outlets.organizationId, organizationId),
      eq(outlets.id, outletId),
      isNull(outlets.deletedAt),
    ),
  })
  return row ? mapOutlet(row) : null
}

import type { RoleDTO } from '@babehwash-laundry-beta/shared/auth'
import { eq } from 'drizzle-orm'
import type { Database } from '../../db/client'
import { memberships } from '../../db/schema'

export type MembershipOutletBinding = {
  organizationId: string
  role: RoleDTO
  outletId: string | null
}

/** Returns organization memberships with outlet bindings for a user (used by `/me`). */
export async function findMembershipOutletBindings({
  db,
  userId,
}: {
  db: Database
  userId: string
}): Promise<MembershipOutletBinding[]> {
  const membershipRowList = await db.query.memberships.findMany({
    where: eq(memberships.userId, userId),
    columns: {
      organizationId: true,
      role: true,
      outletId: true,
    },
  })

  return membershipRowList.map((row) => ({
    organizationId: row.organizationId,
    role: row.role as RoleDTO,
    outletId: row.outletId ?? null,
  }))
}

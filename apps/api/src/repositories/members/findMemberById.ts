import { and, eq } from 'drizzle-orm'
import type { Database } from '../../db/client'
import { memberships } from '../../db/schema'
import { toMemberDTO, type OrganizationMemberDTO } from './findMemberList'

/** Finds a single organization member by membership ID including user profile and avatar fields. */
export async function findMemberById({
  db,
  organizationId,
  memberId,
}: {
  db: Database
  organizationId: string
  memberId: string
}): Promise<OrganizationMemberDTO | null> {
  const membershipRow = await db.query.memberships.findFirst({
    where: and(eq(memberships.organizationId, organizationId), eq(memberships.id, memberId)),
    columns: {
      id: true,
      organizationId: true,
      userId: true,
      role: true,
      outletId: true,
    },
    with: {
      user: {
        columns: {
          email: true,
          fullName: true,
          avatarPreset: true,
          avatarObjectKey: true,
        },
      },
    },
  })
  if (!membershipRow?.user) return null

  return toMemberDTO({
    id: membershipRow.id,
    organizationId: membershipRow.organizationId,
    userId: membershipRow.userId,
    role: membershipRow.role,
    outletId: membershipRow.outletId ?? null,
    user: membershipRow.user,
  })
}

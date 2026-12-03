import type { MemberDTO } from '@babehwash-laundry-beta/shared/contracts'
import type { RoleDTO } from '@babehwash-laundry-beta/shared/auth'
import { eq } from 'drizzle-orm'
import type { Database } from '../../db/client'
import { memberships } from '../../db/schema'
import { buildAvatarFields } from '../../db/types'

export type MembershipWithUserRow = {
  id: string
  organizationId: string
  userId: string
  role: RoleDTO
  outletId: string | null
  user: {
    email: string
    fullName: string | null
    avatarPreset: string | null
    avatarObjectKey: string | null
  }
}

/** Organization member row mapped to the shared MemberDTO contract (includes outletId). */
export type OrganizationMemberDTO = MemberDTO

export function toMemberDTO(row: MembershipWithUserRow): OrganizationMemberDTO {
  return {
    id: row.id,
    organizationId: row.organizationId,
    userId: row.userId,
    email: row.user.email,
    fullName: row.user.fullName,
    role: row.role,
    outletId: row.outletId,
    ...buildAvatarFields({
      avatarPreset: row.user.avatarPreset,
      avatarObjectKey: row.user.avatarObjectKey,
      organizationId: row.organizationId,
      userId: row.userId,
    }),
  }
}

/** Lists all members in an organization sorted deterministically by email ASC then membership ID ASC. */
export async function findMemberList({
  db,
  organizationId,
}: {
  db: Database
  organizationId: string
}): Promise<OrganizationMemberDTO[]> {
  const membershipRowList = await db.query.memberships.findMany({
    where: eq(memberships.organizationId, organizationId),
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

  const memberList: OrganizationMemberDTO[] = []
  for (const membershipRow of membershipRowList) {
    if (!membershipRow.user) continue
    memberList.push(
      toMemberDTO({
        id: membershipRow.id,
        organizationId: membershipRow.organizationId,
        userId: membershipRow.userId,
        role: membershipRow.role,
        outletId: membershipRow.outletId ?? null,
        user: membershipRow.user,
      }),
    )
  }

  return memberList.sort(
    (left, right) => left.email.localeCompare(right.email) || left.id.localeCompare(right.id),
  )
}

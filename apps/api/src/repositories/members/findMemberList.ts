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
  user: {
    email: string
    fullName: string | null
    avatarPreset: string | null
    avatarObjectKey: string | null
  }
}

export function toMemberDTO(row: MembershipWithUserRow): MemberDTO {
  return {
    id: row.id,
    organizationId: row.organizationId,
    userId: row.userId,
    email: row.user.email,
    fullName: row.user.fullName,
    role: row.role,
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
}): Promise<MemberDTO[]> {
  const membershipRowList = await db.query.memberships.findMany({
    where: eq(memberships.organizationId, organizationId),
    columns: {
      id: true,
      organizationId: true,
      userId: true,
      role: true,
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

  const memberList: MemberDTO[] = []
  for (const membershipRow of membershipRowList) {
    if (!membershipRow.user) continue
    memberList.push(
      toMemberDTO({
        id: membershipRow.id,
        organizationId: membershipRow.organizationId,
        userId: membershipRow.userId,
        role: membershipRow.role,
        user: membershipRow.user,
      }),
    )
  }

  return memberList.sort(
    (left, right) => left.email.localeCompare(right.email) || left.id.localeCompare(right.id),
  )
}

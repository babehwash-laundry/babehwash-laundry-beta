import { and, eq } from 'drizzle-orm'
import type { Database } from '../../db/client'
import { memberships } from '../../db/schema'
import type { UserAvatarRecord } from '../../db/types'
import { toUserAvatarRecord } from './findUserAvatarById'

/** Finds a member's avatar record scoped to an organization via relational membership lookup. */
export async function findMemberAvatarByUser({
  db,
  organizationId,
  userId,
}: {
  db: Database
  organizationId: string
  userId: string
}): Promise<UserAvatarRecord | null> {
  const membership = await db.query.memberships.findFirst({
    where: and(eq(memberships.organizationId, organizationId), eq(memberships.userId, userId)),
    columns: { id: true },
    with: {
      user: {
        columns: {
          id: true,
          email: true,
          fullName: true,
          avatarPreset: true,
          avatarObjectKey: true,
        },
      },
    },
  })
  return membership?.user ? toUserAvatarRecord(membership.user) : null
}

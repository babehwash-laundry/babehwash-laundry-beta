import { and, eq, sql } from 'drizzle-orm'
import type { Database } from '../../db/client'
import {
  actorUserIdOf,
  resolveAuditActor,
  throwIfConflictConstraint,
  writeAuditLog,
} from '../../db/repository-helpers'
import { memberships, users } from '../../db/schema'
import { memberSnapshot, type AuditActor, type DeleteMemberResult } from '../../db/types'
import { assertAnotherOwnerRemains } from './updateMember'

/** Removes an organization membership, protects last owner, and cleans up orphaned auth accounts. */
export async function deleteMember({
  db,
  organizationId,
  memberId,
  actor,
}: {
  db: Database
  organizationId: string
  memberId: string
  actor?: AuditActor | undefined
}): Promise<DeleteMemberResult> {
  const actorUserId = actorUserIdOf({ actor })
  return db.transaction(async (tx) => {
    const current = await tx.query.memberships.findFirst({
      where: and(eq(memberships.organizationId, organizationId), eq(memberships.id, memberId)),
      columns: {
        id: true,
        role: true,
        userId: true,
        outletId: true,
      },
      with: {
        user: {
          columns: {
            email: true,
            fullName: true,
            avatarObjectKey: true,
            activeOrganizationId: true,
          },
        },
      },
    })
    if (!current?.user) return { status: 'missing' } as const

    if (current.role === 'owner') {
      await assertAnotherOwnerRemains({
        executor: tx,
        organizationId,
        membershipId: current.id,
      })
    }

    const resolvedActor = await resolveAuditActor({
      executor: tx,
      actor,
      knownUser: {
        id: current.userId,
        email: current.user.email,
        fullName: current.user.fullName,
      },
    })

    try {
      const deletedRowList = await tx
        .delete(memberships)
        .where(and(eq(memberships.organizationId, organizationId), eq(memberships.id, memberId)))
        .returning({ id: memberships.id })
      if (!deletedRowList[0]) return { status: 'missing' } as const

      if (current.user.activeOrganizationId === organizationId) {
        await tx
          .update(users)
          .set({ activeOrganizationId: null, updatedBy: actorUserId })
          .where(and(eq(users.id, current.userId), eq(users.activeOrganizationId, organizationId)))
      }

      const remainingMembership = await tx.query.memberships.findFirst({
        where: eq(memberships.userId, current.userId),
        columns: { id: true },
      })

      const rawAvatarKey = current.user.avatarObjectKey
      const avatarObjectKey = rawAvatarKey && rawAvatarKey.trim().length > 0 ? rawAvatarKey : null
      const canDeleteAuthAccount = !remainingMembership

      if (canDeleteAuthAccount) {
        await tx.execute(sql`DELETE FROM auth.users WHERE id = ${current.userId}::uuid`)
      }

      await writeAuditLog({
        executor: tx,
        organizationId,
        resolvedActor:
          canDeleteAuthAccount && resolvedActor.userId === current.userId
            ? { ...resolvedActor, userId: null }
            : resolvedActor,
        action: 'delete',
        entityType: 'member',
        entityId: current.id,
        beforeData: memberSnapshot({
          id: current.id,
          organizationId,
          userId: current.userId,
          email: current.user.email,
          fullName: current.user.fullName,
          role: current.role,
          outletId: current.outletId ?? null,
        }),
        metadata: {
          userId: current.userId,
          canDeleteAuthAccount,
        },
      })

      return {
        status: 'deleted' as const,
        userId: current.userId,
        avatarObjectKey,
        canDeleteAuthAccount,
      }
    } catch (error) {
      return throwIfConflictConstraint({ error, message: 'Pengguna gagal dihapus' })
    }
  })
}

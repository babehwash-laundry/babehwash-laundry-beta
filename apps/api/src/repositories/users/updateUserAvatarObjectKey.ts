import { eq } from 'drizzle-orm'
import type { Database } from '../../db/client'
import { actorUserIdOf, writeAuditLog } from '../../db/repository-helpers'
import { users } from '../../db/schema'
import { userProfileSnapshot, type AuditActor, type UserAvatarUpdateResult } from '../../db/types'
import { toUserAvatarRecord } from './findUserAvatarById'

/** Updates or clears a user's custom avatar object key inside a locked transaction with audit logging. */
export async function updateUserAvatarObjectKey({
  db,
  userId,
  objectKey,
  actor,
}: {
  db: Database
  userId: string
  objectKey: string | null
  actor?: AuditActor | undefined
}): Promise<UserAvatarUpdateResult | null> {
  const actorUserId = actorUserIdOf({ actor })
  return db.transaction(async (tx) => {
    const currentRowList = await tx
      .select({
        userId: users.id,
        email: users.email,
        fullName: users.fullName,
        avatarPreset: users.avatarPreset,
        avatarObjectKey: users.avatarObjectKey,
        activeOrganizationId: users.activeOrganizationId,
      })
      .from(users)
      .where(eq(users.id, userId))
      .for('update')
      .limit(1)
    const current = currentRowList[0]
    if (!current) return null

    const previousAvatarObjectKey =
      current.avatarObjectKey && current.avatarObjectKey.trim().length > 0
        ? current.avatarObjectKey
        : null
    const nextKey = objectKey && objectKey.trim().length > 0 ? objectKey : null

    const updatedRowList = await tx
      .update(users)
      .set({ avatarObjectKey: nextKey, updatedBy: actorUserId })
      .where(eq(users.id, userId))
      .returning({
        userId: users.id,
        email: users.email,
        fullName: users.fullName,
        avatarPreset: users.avatarPreset,
        avatarObjectKey: users.avatarObjectKey,
        activeOrganizationId: users.activeOrganizationId,
      })
    const updated = updatedRowList[0]
    if (!updated) return null

    const beforeProfile = toUserAvatarRecord(current)
    const afterProfile = toUserAvatarRecord(updated)
    await writeAuditLog({
      executor: tx,
      organizationId: updated.activeOrganizationId ?? current.activeOrganizationId ?? null,
      actor,
      knownUser: {
        id: userId,
        email: afterProfile.email,
        fullName: afterProfile.fullName,
      },
      action: 'update',
      entityType: 'user_profile',
      entityId: userId,
      beforeData: userProfileSnapshot(beforeProfile),
      afterData: userProfileSnapshot(afterProfile),
      metadata: { avatarAction: nextKey ? 'upload' : 'delete' },
    })

    return {
      user: afterProfile,
      previousAvatarObjectKey,
    }
  })
}

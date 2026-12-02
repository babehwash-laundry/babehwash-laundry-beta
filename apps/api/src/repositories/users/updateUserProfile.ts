import { eq } from 'drizzle-orm'
import type { Database } from '../../db/client'
import {
  actorUserIdOf,
  throwIfConflictConstraint,
  writeAuditLog,
} from '../../db/repository-helpers'
import { users, type CreateUserRowDTO } from '../../db/schema'
import {
  normalizeAvatarPreset,
  userProfileSnapshot,
  type AuditActor,
  type UpdateUserProfileInput,
  type UserAvatarUpdateResult,
} from '../../db/types'
import { toUserAvatarRecord } from './findUserAvatarById'

/** Updates a user's profile fields inside a locked transaction and writes a user_profile audit log. */
export async function updateUserProfile({
  db,
  userId,
  input,
  actor,
}: {
  db: Database
  userId: string
  input: UpdateUserProfileInput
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

    const updatePayload: Partial<CreateUserRowDTO> = {}
    if (input.fullName !== undefined) updatePayload.fullName = input.fullName.trim()
    if (input.email !== undefined) updatePayload.email = input.email.trim().toLowerCase()
    if (input.avatarPreset !== undefined) {
      updatePayload.avatarPreset = normalizeAvatarPreset(input.avatarPreset)
    }
    if (input.clearCustomAvatar) updatePayload.avatarObjectKey = null

    if (Object.keys(updatePayload).length === 0) {
      return {
        user: toUserAvatarRecord(current),
        previousAvatarObjectKey,
      }
    }

    updatePayload.updatedBy = actorUserId

    try {
      const updatedRowList = await tx
        .update(users)
        .set(updatePayload)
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
        metadata: input.clearCustomAvatar ? { clearCustomAvatar: true } : null,
      })

      return {
        user: afterProfile,
        previousAvatarObjectKey,
      }
    } catch (error) {
      return throwIfConflictConstraint({ error, message: 'Email sudah digunakan' })
    }
  })
}

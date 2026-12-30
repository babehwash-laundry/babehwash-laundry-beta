import type { UpdateMemberRequestBodyDTO } from '@babehwash-laundry-beta/shared/contracts'
import { and, eq, isNull, ne, sql, type SQL } from 'drizzle-orm'
import type { Database } from '../../db/client'
import {
  actorUserIdOf,
  throwIfConflictConstraint,
  writeAuditLog,
  type DbExecutor,
} from '../../db/repository-helpers'
import { memberships, outlets, users, type CreateUserRowDTO } from '../../db/schema'
import { buildAvatarFields, memberSnapshot, type AuditActor } from '../../db/types'
import { isConstraintError, RepositoryError } from '../../http/errors'
import { hasFullAuthSchema } from './createMember'
import type { OrganizationMemberDTO } from './findMemberList'

export type UpdateMemberInput = UpdateMemberRequestBodyDTO

export async function assertAnotherOwnerRemains({
  executor,
  organizationId,
  membershipId,
}: {
  executor: DbExecutor
  organizationId: string
  membershipId: string
}): Promise<void> {
  const otherOwner = await executor.query.memberships.findFirst({
    where: and(
      eq(memberships.organizationId, organizationId),
      eq(memberships.role, 'owner'),
      ne(memberships.id, membershipId),
    ),
    columns: { id: true },
  })
  if (!otherOwner) {
    throw new RepositoryError('conflict', 'Organisasi harus tetap punya owner')
  }
}

async function assertOutletBelongsToOrganization({
  executor,
  organizationId,
  outletId,
}: {
  executor: DbExecutor
  organizationId: string
  outletId: string
}): Promise<void> {
  const outlet = await executor.query.outlets.findFirst({
    where: and(
      eq(outlets.id, outletId),
      eq(outlets.organizationId, organizationId),
      isNull(outlets.deletedAt),
    ),
    columns: { id: true },
  })
  if (!outlet) {
    throw new RepositoryError('not_found', 'Outlet tidak ditemukan')
  }
}

async function assertEmailAvailable({
  executor,
  normalizedEmail,
  excludeUserId,
}: {
  executor: DbExecutor
  normalizedEmail: string
  excludeUserId: string
}): Promise<void> {
  const duplicatePublic = await executor.query.users.findFirst({
    where: and(sql`lower(btrim(${users.email})) = ${normalizedEmail}`, ne(users.id, excludeUserId)),
    columns: { id: true },
  })
  if (duplicatePublic) {
    throw new RepositoryError('conflict', 'Email sudah terdaftar')
  }

  const duplicateAuthRowList = await executor.execute(sql`
    SELECT id
    FROM auth.users
    WHERE lower(btrim(email)) = ${normalizedEmail}
      AND id <> ${excludeUserId}::uuid
    LIMIT 1
  `)
  if (duplicateAuthRowList[0]) {
    throw new RepositoryError('conflict', 'Email sudah terdaftar')
  }
}

async function syncFullAuthUser({
  executor,
  userId,
  normalizedEmail,
  password,
  trimmedFullName,
}: {
  executor: DbExecutor
  userId: string
  normalizedEmail: string | undefined
  password: string | undefined
  trimmedFullName: string | undefined
}): Promise<void> {
  const authSetList: SQL[] = [sql`updated_at = now()`]
  if (normalizedEmail !== undefined) {
    authSetList.push(
      sql`email = ${normalizedEmail}, email_confirmed_at = COALESCE(email_confirmed_at, now())`,
    )
  }
  if (password !== undefined) {
    authSetList.push(
      sql`encrypted_password = extensions.crypt(${password}, extensions.gen_salt('bf'))`,
    )
  }
  if (trimmedFullName !== undefined) {
    authSetList.push(
      sql`raw_user_meta_data = COALESCE(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('full_name', ${trimmedFullName}::text)`,
    )
  }
  await executor.execute(
    sql`UPDATE auth.users SET ${sql.join(authSetList, sql`, `)} WHERE id = ${userId}::uuid`,
  )

  if (normalizedEmail !== undefined) {
    await executor.execute(sql`
      UPDATE auth.identities
      SET identity_data = identity_data || jsonb_build_object('email', ${normalizedEmail}::text),
          updated_at = now()
      WHERE user_id = ${userId}::uuid
        AND provider = 'email'
    `)
  }

  if (password === undefined) return

  const sessionCheckRowList = await executor.execute(sql`
    SELECT to_regclass('auth.sessions') IS NOT NULL AS has_sessions
  `)
  const hasSessions = Boolean(
    (sessionCheckRowList[0] as { has_sessions?: boolean } | undefined)?.has_sessions,
  )
  if (hasSessions) {
    await executor.execute(sql`DELETE FROM auth.sessions WHERE user_id = ${userId}::uuid`)
  }
}

async function syncMinimalAuthUser({
  executor,
  userId,
  normalizedEmail,
  trimmedFullName,
}: {
  executor: DbExecutor
  userId: string
  normalizedEmail: string | undefined
  trimmedFullName: string | undefined
}): Promise<void> {
  const authSetList: SQL[] = []
  if (normalizedEmail !== undefined) {
    authSetList.push(sql`email = ${normalizedEmail}`)
  }
  if (trimmedFullName !== undefined) {
    authSetList.push(
      sql`raw_user_meta_data = COALESCE(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('full_name', ${trimmedFullName}::text)`,
    )
  }
  if (authSetList.length > 0) {
    await executor.execute(
      sql`UPDATE auth.users SET ${sql.join(authSetList, sql`, `)} WHERE id = ${userId}::uuid`,
    )
  }
}

async function syncAuthUser({
  executor,
  userId,
  normalizedEmail,
  password,
  trimmedFullName,
}: {
  executor: DbExecutor
  userId: string
  normalizedEmail: string | undefined
  password: string | undefined
  trimmedFullName: string | undefined
}): Promise<void> {
  if (normalizedEmail === undefined && password === undefined && trimmedFullName === undefined) {
    return
  }
  const fullAuthSchema = await hasFullAuthSchema(executor)
  if (fullAuthSchema) {
    await syncFullAuthUser({ executor, userId, normalizedEmail, password, trimmedFullName })
    return
  }
  await syncMinimalAuthUser({ executor, userId, normalizedEmail, trimmedFullName })
}

async function applyMembershipUpdate({
  executor,
  organizationId,
  memberId,
  currentRole,
  currentOutletId,
  input,
  actorUserId,
}: {
  executor: DbExecutor
  organizationId: string
  memberId: string
  currentRole: OrganizationMemberDTO['role']
  currentOutletId: string | null
  input: UpdateMemberInput
  actorUserId: string | null
}): Promise<{ role: OrganizationMemberDTO['role']; outletId: string | null }> {
  const membershipPatch: {
    role?: OrganizationMemberDTO['role']
    outletId?: string | null
    updatedBy: string | null
  } = { updatedBy: actorUserId }
  if (input.role !== undefined && input.role !== currentRole) {
    membershipPatch.role = input.role
  }
  if (input.outletId !== undefined) {
    membershipPatch.outletId = input.outletId
  }
  const updatedMembershipList = await executor
    .update(memberships)
    .set(membershipPatch)
    .where(and(eq(memberships.organizationId, organizationId), eq(memberships.id, memberId)))
    .returning({ role: memberships.role, outletId: memberships.outletId })

  if (updatedMembershipList[0]) {
    return {
      role: updatedMembershipList[0].role,
      outletId: updatedMembershipList[0].outletId ?? null,
    }
  }
  return { role: currentRole, outletId: currentOutletId }
}

async function buildUpdatedMemberDTO({
  executor,
  organizationId,
  current,
  updatedRole,
  updatedOutletId,
  normalizedEmail,
  trimmedFullName,
}: {
  executor: DbExecutor
  organizationId: string
  current: {
    id: string
    userId: string
    user: { email: string; fullName: string | null }
  }
  updatedRole: OrganizationMemberDTO['role']
  updatedOutletId: string | null
  normalizedEmail: string | undefined
  trimmedFullName: string | undefined
}): Promise<OrganizationMemberDTO> {
  const profile = await executor.query.users.findFirst({
    where: eq(users.id, current.userId),
    columns: {
      email: true,
      fullName: true,
      avatarPreset: true,
      avatarObjectKey: true,
    },
  })

  return {
    id: current.id,
    organizationId,
    userId: current.userId,
    role: updatedRole,
    outletId: updatedOutletId,
    email: profile?.email ?? normalizedEmail ?? current.user.email,
    fullName:
      profile?.fullName !== undefined
        ? profile.fullName
        : (trimmedFullName ?? current.user.fullName),
    ...buildAvatarFields({
      avatarPreset: profile?.avatarPreset,
      avatarObjectKey: profile?.avatarObjectKey,
      organizationId,
      userId: current.userId,
    }),
  }
}

/** Updates a member's role, profile, outlet binding, and auth credentials while preserving at least one owner. */
export async function updateMember({
  db,
  organizationId,
  memberId,
  input,
  actor,
}: {
  db: Database
  organizationId: string
  memberId: string
  input: UpdateMemberInput
  actor?: AuditActor | undefined
}): Promise<OrganizationMemberDTO | null> {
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
          },
        },
      },
    })
    if (!current?.user) return null

    if (current.role === 'owner' && input.role !== undefined && input.role !== 'owner') {
      await assertAnotherOwnerRemains({
        executor: tx,
        organizationId,
        membershipId: current.id,
      })
    }

    if (input.outletId) {
      await assertOutletBelongsToOrganization({
        executor: tx,
        organizationId,
        outletId: input.outletId,
      })
    }

    const normalizedEmail = input.email !== undefined ? input.email.trim().toLowerCase() : undefined
    const trimmedFullName = input.fullName !== undefined ? input.fullName.trim() : undefined

    if (normalizedEmail !== undefined) {
      await assertEmailAvailable({
        executor: tx,
        normalizedEmail,
        excludeUserId: current.userId,
      })
    }

    try {
      const { role: updatedRole, outletId: updatedOutletId } = await applyMembershipUpdate({
        executor: tx,
        organizationId,
        memberId,
        currentRole: current.role,
        currentOutletId: current.outletId ?? null,
        input,
        actorUserId,
      })

      const userUpdatePayload: Partial<CreateUserRowDTO> = {
        updatedBy: actorUserId,
      }
      if (trimmedFullName !== undefined) userUpdatePayload.fullName = trimmedFullName
      if (normalizedEmail !== undefined) userUpdatePayload.email = normalizedEmail

      await tx.update(users).set(userUpdatePayload).where(eq(users.id, current.userId))

      await syncAuthUser({
        executor: tx,
        userId: current.userId,
        normalizedEmail,
        password: input.password,
        trimmedFullName,
      })

      const updated = await buildUpdatedMemberDTO({
        executor: tx,
        organizationId,
        current: { id: current.id, userId: current.userId, user: current.user },
        updatedRole,
        updatedOutletId,
        normalizedEmail,
        trimmedFullName,
      })

      await writeAuditLog({
        executor: tx,
        organizationId,
        actor,
        action: 'update',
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
        afterData: memberSnapshot(updated),
        metadata: input.password !== undefined ? { passwordChanged: true } : null,
      })

      return updated
    } catch (error) {
      if (isConstraintError(error, '23505')) {
        throw new RepositoryError('conflict', 'Email sudah terdaftar')
      }
      return throwIfConflictConstraint({ error, message: 'Pengguna gagal diperbarui' })
    }
  })
}

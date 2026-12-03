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
      const outlet = await tx.query.outlets.findFirst({
        where: and(
          eq(outlets.id, input.outletId),
          eq(outlets.organizationId, organizationId),
          isNull(outlets.deletedAt),
        ),
        columns: { id: true },
      })
      if (!outlet) {
        throw new RepositoryError('not_found', 'Outlet tidak ditemukan')
      }
    }

    const normalizedEmail = input.email !== undefined ? input.email.trim().toLowerCase() : undefined
    const trimmedFullName = input.fullName !== undefined ? input.fullName.trim() : undefined

    if (normalizedEmail !== undefined) {
      const duplicatePublic = await tx.query.users.findFirst({
        where: and(
          sql`lower(btrim(${users.email})) = ${normalizedEmail}`,
          ne(users.id, current.userId),
        ),
        columns: { id: true },
      })
      if (duplicatePublic) {
        throw new RepositoryError('conflict', 'Email sudah terdaftar')
      }

      const duplicateAuthRowList = await tx.execute(sql`
        SELECT id
        FROM auth.users
        WHERE lower(btrim(email)) = ${normalizedEmail}
          AND id <> ${current.userId}::uuid
        LIMIT 1
      `)
      if (duplicateAuthRowList[0]) {
        throw new RepositoryError('conflict', 'Email sudah terdaftar')
      }
    }

    try {
      let updatedRole = current.role
      let updatedOutletId = current.outletId ?? null
      const membershipPatch: {
        role?: typeof current.role
        outletId?: string | null
        updatedBy: string | null
      } = { updatedBy: actorUserId }
      if (input.role !== undefined && input.role !== current.role) {
        membershipPatch.role = input.role
      }
      if (input.outletId !== undefined) {
        membershipPatch.outletId = input.outletId
      }
      const updatedMembershipList = await tx
        .update(memberships)
        .set(membershipPatch)
        .where(and(eq(memberships.organizationId, organizationId), eq(memberships.id, memberId)))
        .returning({ role: memberships.role, outletId: memberships.outletId })
      if (updatedMembershipList[0]) {
        updatedRole = updatedMembershipList[0].role
        updatedOutletId = updatedMembershipList[0].outletId ?? null
      }

      const userUpdatePayload: Partial<CreateUserRowDTO> = {
        updatedBy: actorUserId,
      }
      if (trimmedFullName !== undefined) userUpdatePayload.fullName = trimmedFullName
      if (normalizedEmail !== undefined) userUpdatePayload.email = normalizedEmail

      await tx.update(users).set(userUpdatePayload).where(eq(users.id, current.userId))

      if (
        normalizedEmail !== undefined ||
        input.password !== undefined ||
        trimmedFullName !== undefined
      ) {
        const fullAuthSchema = await hasFullAuthSchema(tx)
        if (fullAuthSchema) {
          const authSetList: SQL[] = [sql`updated_at = now()`]
          if (normalizedEmail !== undefined) {
            authSetList.push(
              sql`email = ${normalizedEmail}, email_confirmed_at = COALESCE(email_confirmed_at, now())`,
            )
          }
          if (input.password !== undefined) {
            authSetList.push(
              sql`encrypted_password = extensions.crypt(${input.password}, extensions.gen_salt('bf'))`,
            )
          }
          if (trimmedFullName !== undefined) {
            authSetList.push(
              sql`raw_user_meta_data = COALESCE(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('full_name', ${trimmedFullName}::text)`,
            )
          }
          await tx.execute(
            sql`UPDATE auth.users SET ${sql.join(authSetList, sql`, `)} WHERE id = ${current.userId}::uuid`,
          )

          if (normalizedEmail !== undefined) {
            await tx.execute(sql`
              UPDATE auth.identities
              SET identity_data = identity_data || jsonb_build_object('email', ${normalizedEmail}::text),
                  updated_at = now()
              WHERE user_id = ${current.userId}::uuid
                AND provider = 'email'
            `)
          }

          if (input.password !== undefined) {
            const sessionCheckRowList = await tx.execute(sql`
              SELECT to_regclass('auth.sessions') IS NOT NULL AS has_sessions
            `)
            const hasSessions = Boolean(
              (sessionCheckRowList[0] as { has_sessions?: boolean } | undefined)?.has_sessions,
            )
            if (hasSessions) {
              await tx.execute(
                sql`DELETE FROM auth.sessions WHERE user_id = ${current.userId}::uuid`,
              )
            }
          }
        } else {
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
            await tx.execute(
              sql`UPDATE auth.users SET ${sql.join(authSetList, sql`, `)} WHERE id = ${current.userId}::uuid`,
            )
          }
        }
      }

      const profile = await tx.query.users.findFirst({
        where: eq(users.id, current.userId),
        columns: {
          email: true,
          fullName: true,
          avatarPreset: true,
          avatarObjectKey: true,
        },
      })

      const updated: OrganizationMemberDTO = {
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

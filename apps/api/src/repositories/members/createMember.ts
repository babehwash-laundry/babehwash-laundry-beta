import { pickRandomAvatarPreset } from '@babehwash-laundry-beta/shared/auth'
import {
  defaultFullNameFromEmail,
  type CreateMemberRequestBodyDTO,
} from '@babehwash-laundry-beta/shared/contracts'
import { and, eq, isNull, sql } from 'drizzle-orm'
import type { Database } from '../../db/client'
import {
  actorUserIdOf,
  throwIfConflictConstraint,
  writeAuditLog,
  type DbExecutor,
} from '../../db/repository-helpers'
import { memberships, outlets, users } from '../../db/schema'
import { buildAvatarFields, memberSnapshot, type AuditActor } from '../../db/types'
import { isConstraintError, RepositoryError } from '../../http/errors'
import type { OrganizationMemberDTO } from './findMemberList'

export type CreateMemberInput = CreateMemberRequestBodyDTO

export async function hasFullAuthSchema(executor: DbExecutor): Promise<boolean> {
  const rowList = await executor.execute(sql`
    SELECT EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'auth'
        AND table_name = 'users'
        AND column_name = 'instance_id'
    ) AS has_instance_id
  `)
  const first = rowList[0] as { has_instance_id?: boolean } | undefined
  return Boolean(first?.has_instance_id)
}

/** Creates an auth user, public user profile, and organization membership inside one transaction. */
export async function createMember({
  db,
  organizationId,
  input,
  actor,
}: {
  db: Database
  organizationId: string
  input: CreateMemberInput
  actor?: AuditActor | undefined
}): Promise<OrganizationMemberDTO> {
  const email = input.email.trim().toLowerCase()
  const fullName = input.fullName.trim() || defaultFullNameFromEmail(email)
  const actorUserId = actorUserIdOf({ actor })
  const outletId = input.outletId === undefined ? null : input.outletId

  return db.transaction(async (tx) => {
    if (outletId) {
      const outlet = await tx.query.outlets.findFirst({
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

    const duplicatePublic = await tx.query.users.findFirst({
      where: sql`lower(btrim(${users.email})) = ${email}`,
      columns: { id: true },
    })
    if (duplicatePublic) {
      throw new RepositoryError('conflict', 'Email sudah terdaftar')
    }

    const duplicateAuthRowList = await tx.execute(sql`
      SELECT id
      FROM auth.users
      WHERE lower(btrim(email)) = ${email}
      LIMIT 1
    `)
    if (duplicateAuthRowList[0]) {
      throw new RepositoryError('conflict', 'Email sudah terdaftar')
    }

    const userId = crypto.randomUUID()
    const fullAuthSchema = await hasFullAuthSchema(tx)

    try {
      if (fullAuthSchema) {
        await tx.execute(sql`
          INSERT INTO auth.users (
            instance_id,
            id,
            aud,
            role,
            email,
            encrypted_password,
            email_confirmed_at,
            raw_app_meta_data,
            raw_user_meta_data,
            created_at,
            updated_at,
            confirmation_token,
            email_change,
            email_change_token_new,
            recovery_token
          )
          VALUES (
            '00000000-0000-0000-0000-000000000000'::uuid,
            ${userId}::uuid,
            'authenticated',
            'authenticated',
            ${email},
            extensions.crypt(${input.password}, extensions.gen_salt('bf')),
            now(),
            '{"provider":"email","providers":["email"]}'::jsonb,
            jsonb_build_object('full_name', ${fullName}::text),
            now(),
            now(),
            '',
            '',
            '',
            ''
          )
        `)

        await tx.execute(sql`
          INSERT INTO auth.identities (
            id,
            user_id,
            identity_data,
            provider,
            provider_id,
            last_sign_in_at,
            created_at,
            updated_at
          )
          VALUES (
            gen_random_uuid(),
            ${userId}::uuid,
            jsonb_build_object(
              'sub', ${userId}::text,
              'email', ${email}::text,
              'email_verified', true,
              'phone_verified', false
            ),
            'email',
            ${userId}::text,
            now(),
            now(),
            now()
          )
        `)
      } else {
        await tx.execute(sql`
          INSERT INTO auth.users (id, email, raw_user_meta_data)
          VALUES (
            ${userId}::uuid,
            ${email},
            jsonb_build_object('full_name', ${fullName}::text)
          )
        `)
      }
    } catch (error) {
      if (isConstraintError(error, '23505')) {
        throw new RepositoryError('conflict', 'Email sudah terdaftar')
      }
      throw error
    }

    const upsertedUserList = await tx
      .insert(users)
      .values({
        id: userId,
        email,
        fullName,
        avatarPreset: pickRandomAvatarPreset(),
        activeOrganizationId: organizationId,
        updatedBy: actorUserId,
      })
      .onConflictDoUpdate({
        target: users.id,
        set: {
          email,
          fullName,
          activeOrganizationId: sql`coalesce(${users.activeOrganizationId}, ${organizationId}::uuid)`,
          updatedBy: actorUserId,
        },
      })
      .returning({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        avatarPreset: users.avatarPreset,
        avatarObjectKey: users.avatarObjectKey,
      })
    const user = upsertedUserList[0]
    if (!user) throw new RepositoryError('conflict', 'Pengguna gagal disimpan')

    try {
      const insertedMembershipList = await tx
        .insert(memberships)
        .values({
          organizationId,
          userId: user.id,
          role: input.role,
          outletId,
          createdBy: actorUserId,
        })
        .returning({
          id: memberships.id,
          organizationId: memberships.organizationId,
          userId: memberships.userId,
          role: memberships.role,
          outletId: memberships.outletId,
        })
      const membershipRow = insertedMembershipList[0]
      if (!membershipRow) throw new RepositoryError('conflict', 'Anggota gagal disimpan')

      const created: OrganizationMemberDTO = {
        id: membershipRow.id,
        organizationId: membershipRow.organizationId,
        userId: membershipRow.userId,
        role: membershipRow.role,
        outletId: membershipRow.outletId ?? null,
        email: user.email,
        fullName: user.fullName,
        ...buildAvatarFields({
          avatarPreset: user.avatarPreset,
          avatarObjectKey: user.avatarObjectKey,
          organizationId: membershipRow.organizationId,
          userId: membershipRow.userId,
        }),
      }
      await writeAuditLog({
        executor: tx,
        organizationId,
        actor,
        action: 'create',
        entityType: 'member',
        entityId: created.id,
        afterData: memberSnapshot(created),
      })
      return created
    } catch (error) {
      if (isConstraintError(error, '23505')) {
        throw new RepositoryError('conflict', 'Email ini sudah punya akses')
      }
      return throwIfConflictConstraint({ error, message: 'Anggota gagal disimpan' })
    }
  })
}

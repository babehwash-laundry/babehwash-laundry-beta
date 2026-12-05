import type { CreateInvitationResponse } from '@babehwash-laundry-beta/shared/contracts'
import { and, eq, isNull, sql } from 'drizzle-orm'
import type { Database } from '../../db/client'
import { throwIfConflictConstraint, writeAuditLog } from '../../db/repository-helpers'
import { memberships, organizationInvitations, organizations, users } from '../../db/schema'
import { RepositoryError } from '../../http/errors'
import { toInvitationSummary } from './mapInvitation'
import { generateInvitationToken, hashInvitationToken } from './token'
import type { CreateInvitationParams } from './types'

const DEFAULT_EXPIRES_IN_DAYS = 7

/**
 * Creates (or refreshes) an organization invitation, persisting only the SHA-256 `token_hash`
 * and returning the raw `inviteToken` once in the response.
 */
export async function createInvitation({
  db,
  organizationId,
  invitedByUserId,
  input,
  actor,
}: CreateInvitationParams & { db: Database }): Promise<CreateInvitationResponse> {
  const email = input.email.trim().toLowerCase()
  const expiresInDays = input.expiresInDays ?? DEFAULT_EXPIRES_IN_DAYS
  const expiresAt = new Date(Date.now() + expiresInDays * 86_400_000)

  const inviteToken = generateInvitationToken()
  const tokenHash = await hashInvitationToken(inviteToken)

  return db.transaction(async (tx) => {
    try {
      const organization = await tx.query.organizations.findFirst({
        where: eq(organizations.id, organizationId),
        columns: { id: true, name: true },
      })
      if (!organization) {
        throw new RepositoryError('not_found', 'Organisasi tidak ditemukan')
      }

      const existingMember = await tx
        .select({ membershipId: memberships.id })
        .from(memberships)
        .innerJoin(users, eq(memberships.userId, users.id))
        .where(
          and(
            eq(memberships.organizationId, organizationId),
            sql`lower(btrim(${users.email})) = ${email}`,
          ),
        )
        .limit(1)

      if (existingMember[0]) {
        throw new RepositoryError(
          'conflict',
          'Pengguna dengan email ini sudah menjadi anggota organisasi',
        )
      }

      // Replace any stale pending invitation for the same org + email so owners can re-issue lost tokens.
      await tx
        .delete(organizationInvitations)
        .where(
          and(
            eq(organizationInvitations.organizationId, organizationId),
            sql`lower(btrim(${organizationInvitations.email})) = ${email}`,
            isNull(organizationInvitations.acceptedAt),
          ),
        )

      const insertedList = await tx
        .insert(organizationInvitations)
        .values({
          organizationId,
          email,
          tokenHash,
          role: input.role,
          invitedBy: invitedByUserId,
          expiresAt,
        })
        .returning({
          id: organizationInvitations.id,
          organizationId: organizationInvitations.organizationId,
          email: organizationInvitations.email,
          role: organizationInvitations.role,
          invitedBy: organizationInvitations.invitedBy,
          expiresAt: organizationInvitations.expiresAt,
          acceptedAt: organizationInvitations.acceptedAt,
          createdAt: organizationInvitations.createdAt,
        })

      const row = insertedList[0]
      if (!row) {
        throw new RepositoryError('conflict', 'Undangan gagal disimpan')
      }

      let invitedByName = actor?.fullName ?? null
      if (invitedByName === null && row.invitedBy) {
        const inviter = await tx.query.users.findFirst({
          where: eq(users.id, row.invitedBy),
          columns: { fullName: true },
        })
        invitedByName = inviter?.fullName ?? null
      }

      const invitation = toInvitationSummary({
        ...row,
        organizationName: organization.name,
        invitedByName,
      })

      await writeAuditLog({
        executor: tx,
        organizationId,
        actor,
        fallbackUserId: invitedByUserId,
        action: 'create',
        entityType: 'member',
        entityId: row.id,
        afterData: {
          invitationId: row.id,
          organizationId: row.organizationId,
          email: row.email,
          role: row.role,
          expiresAt: row.expiresAt,
        },
        metadata: { kind: 'organization_invitation' },
      })

      return {
        invitation,
        inviteToken,
      }
    } catch (error) {
      if (error instanceof RepositoryError) throw error
      return throwIfConflictConstraint({ error, message: 'Undangan gagal disimpan' })
    }
  })
}

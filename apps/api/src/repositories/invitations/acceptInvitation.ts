import type { AcceptInvitationResponse } from '@babehwash-laundry-beta/shared/contracts'
import { and, eq, isNull } from 'drizzle-orm'
import type { Database } from '../../db/client'
import { writeAuditLog } from '../../db/repository-helpers'
import { memberships, organizationInvitations, organizations, users } from '../../db/schema'
import { memberSnapshot } from '../../db/types'
import { isConstraintError } from '../../http/errors'
import { toInvitationSummary } from './mapInvitation'
import { InvitationError, type AcceptInvitationParams } from './types'

/**
 * Validates an invitation by `tokenHash` or `invitationId`, checks email match, acceptance,
 * and expiration, then creates the membership and updates `active_organization_id`.
 */
export async function acceptInvitation({
  db,
  userId,
  email,
  tokenHash,
  invitationId,
  actor,
}: AcceptInvitationParams & { db: Database }): Promise<AcceptInvitationResponse> {
  const filter = tokenHash
    ? eq(organizationInvitations.tokenHash, tokenHash)
    : invitationId
      ? eq(organizationInvitations.id, invitationId)
      : null

  if (!filter) {
    throw new InvitationError(400, 'validation_error', 'Berikan token undangan atau invitationId')
  }

  const normalizedEmail = email.trim().toLowerCase()

  return db.transaction(async (tx) => {
    const existingUser = await tx.query.users.findFirst({
      where: eq(users.id, userId),
      columns: { id: true, email: true, fullName: true },
    })
    if (!existingUser) {
      throw new InvitationError(404, 'not_found', 'Pengguna tidak ditemukan')
    }

    const foundList = await tx
      .select({
        id: organizationInvitations.id,
        organizationId: organizationInvitations.organizationId,
        organizationName: organizations.name,
        email: organizationInvitations.email,
        role: organizationInvitations.role,
        invitedBy: organizationInvitations.invitedBy,
        invitedByName: users.fullName,
        expiresAt: organizationInvitations.expiresAt,
        acceptedAt: organizationInvitations.acceptedAt,
        createdAt: organizationInvitations.createdAt,
      })
      .from(organizationInvitations)
      .innerJoin(organizations, eq(organizationInvitations.organizationId, organizations.id))
      .leftJoin(users, eq(organizationInvitations.invitedBy, users.id))
      .where(filter)
      .limit(1)

    const row = foundList[0]
    if (!row) {
      throw new InvitationError(404, 'not_found', 'Undangan tidak ditemukan')
    }

    if (row.email.trim().toLowerCase() !== normalizedEmail) {
      throw new InvitationError(
        403,
        'forbidden',
        'Email akun Anda tidak sesuai dengan undangan ini',
      )
    }

    if (row.acceptedAt !== null) {
      throw new InvitationError(409, 'conflict', 'Undangan sudah diterima sebelumnya')
    }

    if (row.expiresAt.getTime() <= Date.now()) {
      throw new InvitationError(410, 'invitation_expired', 'Undangan sudah kedaluwarsa')
    }

    const existingMembership = await tx.query.memberships.findFirst({
      where: and(
        eq(memberships.organizationId, row.organizationId),
        eq(memberships.userId, userId),
      ),
      columns: { id: true },
    })
    if (existingMembership) {
      throw new InvitationError(409, 'conflict', 'Anda sudah tergabung dalam organisasi ini')
    }

    const acceptedRows = await tx
      .update(organizationInvitations)
      .set({ acceptedAt: new Date() })
      .where(
        and(eq(organizationInvitations.id, row.id), isNull(organizationInvitations.acceptedAt)),
      )
      .returning({ acceptedAt: organizationInvitations.acceptedAt })

    const acceptedAt = acceptedRows[0]?.acceptedAt
    if (!acceptedAt) {
      throw new InvitationError(409, 'conflict', 'Undangan sudah diterima sebelumnya')
    }

    let membershipId: string
    try {
      const insertedMembershipList = await tx
        .insert(memberships)
        .values({
          organizationId: row.organizationId,
          userId,
          role: row.role,
          outletId: null,
          createdBy: userId,
          updatedBy: userId,
        })
        .returning({ id: memberships.id })

      const inserted = insertedMembershipList[0]
      if (!inserted) {
        throw new InvitationError(409, 'conflict', 'Keanggotaan gagal disimpan')
      }
      membershipId = inserted.id
    } catch (error) {
      if (isConstraintError(error, '23505')) {
        throw new InvitationError(409, 'conflict', 'Anda sudah tergabung dalam organisasi ini')
      }
      throw error
    }

    await tx
      .update(users)
      .set({
        activeOrganizationId: row.organizationId,
        updatedBy: userId,
      })
      .where(eq(users.id, userId))

    await writeAuditLog({
      executor: tx,
      organizationId: row.organizationId,
      actor,
      knownUser: existingUser,
      action: 'create',
      entityType: 'member',
      entityId: membershipId,
      afterData: memberSnapshot({
        id: membershipId,
        organizationId: row.organizationId,
        userId,
        email: existingUser.email,
        fullName: existingUser.fullName,
        role: row.role,
        outletId: null,
      }),
      metadata: {
        kind: 'invitation_accepted',
        invitationId: row.id,
      },
    })

    return {
      invitation: toInvitationSummary({
        ...row,
        acceptedAt,
      }),
      membership: {
        organizationId: row.organizationId,
        organizationName: row.organizationName,
        role: row.role,
        outletId: null,
      },
      activeOrganizationId: row.organizationId,
    }
  })
}

import type { InvitationSummary } from '@babehwash-laundry-beta/shared/contracts'
import { and, desc, eq, gt, isNull, sql } from 'drizzle-orm'
import type { Database } from '../../db/client'
import { organizationInvitations, organizations, users } from '../../db/schema'
import { toInvitationSummary } from './mapInvitation'

/** Lists active, unaccepted invitations addressed to the given email (case-insensitive). */
export async function listPendingInvitationsByEmail({
  db,
  email,
}: {
  db: Database
  email: string
}): Promise<InvitationSummary[]> {
  const normalizedEmail = email.trim().toLowerCase()
  const now = new Date()

  const rows = await db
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
    .where(
      and(
        sql`lower(btrim(${organizationInvitations.email})) = ${normalizedEmail}`,
        isNull(organizationInvitations.acceptedAt),
        gt(organizationInvitations.expiresAt, now),
      ),
    )
    .orderBy(desc(organizationInvitations.createdAt))

  return rows.map((row) => toInvitationSummary(row))
}

import { and, eq } from 'drizzle-orm'
import type { Database } from '../../db/client'
import { memberships, users } from '../../db/schema'
import { RepositoryError } from '../../http/errors'
import {
  OrganizationError,
  type SetActiveOrganizationParams,
  type SetActiveOrganizationResult,
} from './types'

/**
 * Verifies user membership in `organizationId` and updates `public.users.active_organization_id`.
 */
export async function setActiveOrganization({
  db,
  userId,
  organizationId,
}: SetActiveOrganizationParams & { db: Database }): Promise<SetActiveOrganizationResult> {
  const membership = await db.query.memberships.findFirst({
    where: and(eq(memberships.organizationId, organizationId), eq(memberships.userId, userId)),
    columns: { id: true },
  })
  if (!membership) {
    throw new OrganizationError(403, 'forbidden', 'Anda tidak memiliki akses ke organisasi ini')
  }

  const updated = await db
    .update(users)
    .set({
      activeOrganizationId: organizationId,
      updatedBy: userId,
    })
    .where(eq(users.id, userId))
    .returning({ activeOrganizationId: users.activeOrganizationId })

  const row = updated[0]
  if (!row || !row.activeOrganizationId) {
    throw new RepositoryError('not_found', 'Pengguna tidak ditemukan')
  }

  return { activeOrganizationId: row.activeOrganizationId }
}

import {
  createInitialOrganizationSetupState,
  type CreateOrganizationResponse,
} from '@babehwash-laundry-beta/shared/contracts'
import { eq } from 'drizzle-orm'
import type { Database } from '../../db/client'
import { throwIfConflictConstraint, writeAuditLog } from '../../db/repository-helpers'
import { memberships, organizations, users } from '../../db/schema'
import { RepositoryError } from '../../http/errors'
import type { CreateOrganizationParams } from './types'

/**
 * Creates a new organization, assigns the creator as `owner`, updates `active_organization_id`,
 * and records an organization creation audit log inside one transaction.
 */
export async function createOrganization({
  db,
  userId,
  input,
  actor,
}: CreateOrganizationParams & { db: Database }): Promise<CreateOrganizationResponse> {
  const name = input.name.trim()
  const currency = (input.currency ?? 'IDR').trim().toUpperCase()
  const currencyScale = input.currencyScale ?? 0

  return db.transaction(async (tx) => {
    try {
      const existingUser = await tx.query.users.findFirst({
        where: eq(users.id, userId),
        columns: { id: true },
      })
      if (!existingUser) {
        throw new RepositoryError('not_found', 'Pengguna tidak ditemukan')
      }

      const insertedOrgList = await tx
        .insert(organizations)
        .values({
          name,
          currency,
          currencyScale,
          setupState: createInitialOrganizationSetupState(),
          updatedBy: userId,
        })
        .returning({
          id: organizations.id,
          name: organizations.name,
          currency: organizations.currency,
          currencyScale: organizations.currencyScale,
          createdAt: organizations.createdAt,
        })

      const org = insertedOrgList[0]
      if (!org) {
        throw new RepositoryError('conflict', 'Organisasi gagal disimpan')
      }

      await tx.insert(memberships).values({
        organizationId: org.id,
        userId,
        role: 'owner',
        outletId: null,
        createdBy: userId,
        updatedBy: userId,
      })

      await tx
        .update(users)
        .set({
          activeOrganizationId: org.id,
          updatedBy: userId,
        })
        .where(eq(users.id, userId))

      const organizationDto = {
        id: org.id,
        name: org.name,
        currency: org.currency,
        currencyScale: org.currencyScale,
        createdAt:
          org.createdAt instanceof Date ? org.createdAt.toISOString() : String(org.createdAt),
      }

      await writeAuditLog({
        executor: tx,
        organizationId: org.id,
        actor,
        fallbackUserId: userId,
        action: 'create',
        entityType: 'organization',
        entityId: org.id,
        afterData: organizationDto,
      })

      return {
        organization: organizationDto,
        membership: {
          organizationId: org.id,
          organizationName: org.name,
          role: 'owner',
          outletId: null,
        },
        activeOrganizationId: org.id,
      }
    } catch (error) {
      if (error instanceof RepositoryError) throw error
      return throwIfConflictConstraint({ error, message: 'Organisasi gagal disimpan' })
    }
  })
}

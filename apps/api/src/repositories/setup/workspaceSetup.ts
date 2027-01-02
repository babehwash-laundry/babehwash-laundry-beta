import {
  OrganizationSetupStateSchema,
  hasPendingOrganizationSetup,
  toWorkspaceSetupStatus,
  type OrganizationSetupState,
  type RunWorkspaceSeedStepResponse,
  type WorkspaceSeedStepId,
  type WorkspaceSetupStatus,
} from '@babehwash-laundry-beta/shared/contracts'
import { eq } from 'drizzle-orm'
import type { Database } from '../../db/client'
import { actorUserIdOf } from '../../db/repository-helpers'
import { organizations } from '../../db/schema'
import type { AuditActor } from '../../db/types'
import { RepositoryError } from '../../http/errors'
import { WORKSPACE_SEED_HANDLERS } from './seedHandlers'

function parseOrganizationSetupState(raw: unknown): OrganizationSetupState | null {
  if (raw === null || raw === undefined) return null
  const parsed = OrganizationSetupStateSchema.safeParse(raw)
  return parsed.success ? parsed.data : null
}

/** Returns true if the given organization still has pending workspace setup steps. */
export async function getOrganizationSetupPending({
  db,
  organizationId,
}: {
  db: Database
  organizationId: string
}): Promise<boolean> {
  const row = await db.query.organizations.findFirst({
    where: eq(organizations.id, organizationId),
    columns: { setupState: true },
  })
  return hasPendingOrganizationSetup(parseOrganizationSetupState(row?.setupState))
}

/** Loads the workspace setup status view for an organization. */
export async function getOrganizationSetupStatus({
  db,
  organizationId,
}: {
  db: Database
  organizationId: string
}): Promise<WorkspaceSetupStatus> {
  const row = await db.query.organizations.findFirst({
    where: eq(organizations.id, organizationId),
    columns: { id: true, setupState: true },
  })
  if (!row) {
    throw new RepositoryError('not_found', 'Organisasi tidak ditemukan')
  }
  return toWorkspaceSetupStatus(row.id, parseOrganizationSetupState(row.setupState))
}

/**
 * Executes a single workspace seeding step idempotently inside a single DB transaction
 * using a row-level `FOR UPDATE` lock on `organizations`.
 */
export async function runOrganizationSetupStep({
  db,
  organizationId,
  stepId,
  actor,
}: {
  db: Database
  organizationId: string
  stepId: WorkspaceSeedStepId
  actor?: AuditActor | undefined
}): Promise<RunWorkspaceSeedStepResponse> {
  return db.transaction(async (tx) => {
    const lockedRows = await tx
      .select({
        id: organizations.id,
        setupState: organizations.setupState,
      })
      .from(organizations)
      .where(eq(organizations.id, organizationId))
      .for('update')

    const org = lockedRows[0]
    if (!org) {
      throw new RepositoryError('not_found', 'Organisasi tidak ditemukan')
    }

    const currentState = parseOrganizationSetupState(org.setupState)
    if (!currentState || !currentState.requiredSteps.includes(stepId)) {
      return {
        step: stepId,
        status: 'skipped',
        seededCount: 0,
        alreadySeeded: true,
        setup: toWorkspaceSetupStatus(organizationId, currentState),
      }
    }

    const existing = currentState.completedSteps[stepId]
    if (existing) {
      return {
        step: stepId,
        status: 'skipped',
        seededCount: existing.seededCount,
        alreadySeeded: true,
        setup: toWorkspaceSetupStatus(organizationId, currentState),
      }
    }

    const handler = WORKSPACE_SEED_HANDLERS[stepId]
    const result = await handler({ tx, organizationId, actor })

    const nextState: OrganizationSetupState = {
      version: currentState.version,
      requiredSteps: currentState.requiredSteps,
      completedSteps: {
        ...currentState.completedSteps,
        [stepId]: {
          completedAt: new Date().toISOString(),
          seededCount: result.seededCount,
        },
      },
    }

    await tx
      .update(organizations)
      .set({
        setupState: nextState,
        updatedBy: actorUserIdOf({ actor }),
      })
      .where(eq(organizations.id, organizationId))

    return {
      step: stepId,
      status: 'seeded',
      seededCount: result.seededCount,
      alreadySeeded: false,
      ...(result.codes ? { codes: result.codes } : {}),
      setup: toWorkspaceSetupStatus(organizationId, nextState),
    }
  })
}

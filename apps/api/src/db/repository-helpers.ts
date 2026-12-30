import type { AuditActionDTO, AuditEntityTypeDTO } from '@babehwash-laundry-beta/shared/contracts'
import { eq } from 'drizzle-orm'
import { isConstraintError, RepositoryError } from '../http/errors'
import type { Database } from './client'
import { auditLogs, users } from './schema'
import { sanitizeAuditRecord, type AuditActor, type DeleteResult } from './types'

export type DbExecutor = Pick<
  Database,
  'select' | 'insert' | 'update' | 'delete' | 'execute' | 'query'
>

export type ResolvedAuditActor = {
  userId: string | null
  email: string | null
  fullName: string | null
}

/** Converts a bigint minor amount to its wire string representation. */
export function minor(value: bigint): string {
  return value.toString()
}

/** Converts a wire minor amount string to bigint. */
export function asMinor(value: string): bigint {
  return BigInt(value)
}

/** Normalizes optional nullable string inputs to null when undefined. */
export function blank(value: string | null | undefined): string | null {
  return value ?? null
}

/** Extracts numeric count total from a single-row count query result. */
export function totalOf(rowList: { total: number }[]): number {
  return Number(rowList[0]?.total ?? 0)
}

/** Escapes `%`, `_`, and `\` for PostgreSQL `ILIKE` pattern matching. */
export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (match) => `\\${match}`)
}

/** Resolves the actor user ID, falling back to an explicit user ID when actor is omitted. */
export function actorUserIdOf(input: {
  actor?: AuditActor | undefined
  fallbackUserId?: string | null | undefined
}): string | null {
  return input.actor?.userId ?? input.fallbackUserId ?? null
}

type ActorIdentity = {
  email: string | null | undefined
  fullName: string | null | undefined
}

function mergeActorIdentity(
  current: ActorIdentity,
  fallback: { email: string | null; fullName: string | null },
): ActorIdentity {
  return {
    email: current.email === undefined ? fallback.email : current.email,
    fullName: current.fullName === undefined ? fallback.fullName : current.fullName,
  }
}

async function fetchActorIdentity(
  executor: DbExecutor,
  userId: string,
): Promise<{
  email: string | null
  fullName: string | null
}> {
  const found = await executor.query.users.findFirst({
    where: eq(users.id, userId),
    columns: { email: true, fullName: true },
  })
  return {
    email: found?.email ?? null,
    fullName: found?.fullName ?? null,
  }
}

/** Resolves full actor identity (userId, email, fullName) for audit log entries. */
export async function resolveAuditActor({
  executor,
  actor,
  fallbackUserId,
  knownUser,
}: {
  executor: DbExecutor
  actor?: AuditActor | undefined
  fallbackUserId?: string | null | undefined
  knownUser?: { id: string; email: string; fullName: string | null } | undefined
}): Promise<ResolvedAuditActor> {
  const userId = actorUserIdOf({ actor, fallbackUserId })
  if (!userId) {
    return {
      userId: null,
      email: actor?.email ?? null,
      fullName: actor?.fullName ?? null,
    }
  }

  let identity: ActorIdentity = {
    email: actor?.email,
    fullName: actor?.fullName,
  }

  if (knownUser?.id === userId) {
    identity = mergeActorIdentity(identity, knownUser)
  }

  if (identity.email === undefined || identity.fullName === undefined) {
    identity = mergeActorIdentity(identity, await fetchActorIdentity(executor, userId))
  }

  return {
    userId,
    email: identity.email ?? null,
    fullName: identity.fullName ?? null,
  }
}

/** Appends a sanitized audit log row using the provided database or transaction executor. */
export async function writeAuditLog({
  executor,
  organizationId,
  actor,
  fallbackUserId,
  knownUser,
  resolvedActor,
  action,
  entityType,
  entityId,
  beforeData,
  afterData,
  metadata,
}: {
  executor: DbExecutor
  organizationId: string | null
  actor?: AuditActor | undefined
  fallbackUserId?: string | null | undefined
  knownUser?: { id: string; email: string; fullName: string | null } | undefined
  resolvedActor?: ResolvedAuditActor | undefined
  action: AuditActionDTO
  entityType: AuditEntityTypeDTO
  entityId: string
  beforeData?: Record<string, unknown> | null | undefined
  afterData?: Record<string, unknown> | null | undefined
  metadata?: Record<string, unknown> | null | undefined
}): Promise<void> {
  const resolved =
    resolvedActor ??
    (await resolveAuditActor({
      executor,
      actor,
      fallbackUserId,
      knownUser,
    }))

  await executor.insert(auditLogs).values({
    organizationId,
    actorUserId: resolved.userId,
    actorEmail: resolved.email,
    actorFullName: resolved.fullName,
    action,
    entityType,
    entityId,
    beforeData: sanitizeAuditRecord(beforeData),
    afterData: sanitizeAuditRecord(afterData),
    metadata: sanitizeAuditRecord(metadata),
  })
}

/** Converts PostgreSQL FK/unique constraint errors (`23503`, `23505`) into domain conflicts. */
export function throwIfConflictConstraint({
  error,
  message,
}: {
  error: unknown
  message: string
}): never {
  if (isConstraintError(error, '23503') || isConstraintError(error, '23505')) {
    throw new RepositoryError('conflict', message)
  }
  throw error
}

/** Executes a transactional entity delete with snapshot lookup, audit logging, and FK conflict handling. */
export async function deleteEntityWithAudit<TBefore>({
  db,
  selectBefore,
  deleteRow,
  organizationId,
  entityType,
  entityId,
  actor,
  toSnapshot,
}: {
  db: Database
  selectBefore: (tx: DbExecutor) => Promise<TBefore | null>
  deleteRow: (tx: DbExecutor) => Promise<boolean>
  organizationId: string
  entityType: AuditEntityTypeDTO
  entityId: string
  actor?: AuditActor | undefined
  toSnapshot: (before: TBefore) => Record<string, unknown>
}): Promise<DeleteResult> {
  try {
    return await db.transaction(async (tx) => {
      const before = await selectBefore(tx)
      if (!before) return 'missing'
      const deleted = await deleteRow(tx)
      if (!deleted) return 'missing'
      await writeAuditLog({
        executor: tx,
        organizationId,
        actor,
        action: 'delete',
        entityType,
        entityId,
        beforeData: toSnapshot(before),
      })
      return 'deleted'
    })
  } catch (error) {
    if (
      isConstraintError(error, '23001') ||
      isConstraintError(error, '23503') ||
      isConstraintError(error, '23505')
    ) {
      return 'conflict'
    }
    throw error
  }
}

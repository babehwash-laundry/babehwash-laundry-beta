import type {
  CreatePerfumeInputDTO,
  PaginationParamsDTO,
  PerfumeDTO,
} from '@babehwash-laundry-beta/shared/contracts'
import type { AuditEntityTypeDTO } from '@babehwash-laundry-beta/shared/contracts'
import { and, asc, count, eq, ilike, isNull, or, type SQL } from 'drizzle-orm'
import type { Database } from '../../db/client'
import {
  actorUserIdOf,
  escapeLikePattern,
  throwIfConflictConstraint,
  totalOf,
  writeAuditLog,
} from '../../db/repository-helpers'
import { perfumes } from '../../db/schema'
import type { AuditActor, DeleteResult } from '../../db/types'
import { RepositoryError } from '../../http/errors'
import { mapPerfume } from './mapMaster'

export type PerfumePage = {
  items: PerfumeDTO[]
  page: number
  pageSize: number
  total: number
}

export type UpdatePerfumeInput = Partial<CreatePerfumeInputDTO>

function snapshot(perfume: PerfumeDTO): Record<string, unknown> {
  return { ...perfume }
}

export async function findPerfumeList({
  db,
  organizationId,
  query,
}: {
  db: Database
  organizationId: string
  query: PaginationParamsDTO
}): Promise<PerfumePage> {
  const page = query.page
  const pageSize = query.pageSize
  const offset = (page - 1) * pageSize
  const filterList: SQL[] = [
    eq(perfumes.organizationId, organizationId),
    isNull(perfumes.deletedAt),
  ]
  const search = query.search?.trim()
  if (search && search.length > 0) {
    const pattern = `%${escapeLikePattern(search)}%`
    filterList.push(or(ilike(perfumes.name, pattern), ilike(perfumes.code, pattern))!)
  }
  const where = and(...filterList)
  const [rowList, countRowList] = await Promise.all([
    db.query.perfumes.findMany({
      where,
      orderBy: [asc(perfumes.name), asc(perfumes.id)],
      limit: pageSize,
      offset,
    }),
    db.select({ total: count() }).from(perfumes).where(where),
  ])
  return {
    items: rowList.map(mapPerfume),
    page,
    pageSize,
    total: totalOf(countRowList),
  }
}

export async function findPerfumeById({
  db,
  organizationId,
  perfumeId,
}: {
  db: Database
  organizationId: string
  perfumeId: string
}): Promise<PerfumeDTO | null> {
  const row = await db.query.perfumes.findFirst({
    where: and(
      eq(perfumes.organizationId, organizationId),
      eq(perfumes.id, perfumeId),
      isNull(perfumes.deletedAt),
    ),
  })
  return row ? mapPerfume(row) : null
}

export async function createPerfume({
  db,
  organizationId,
  input,
  actor,
}: {
  db: Database
  organizationId: string
  input: CreatePerfumeInputDTO
  actor?: AuditActor | undefined
}): Promise<PerfumeDTO> {
  const actorUserId = actorUserIdOf({ actor })
  return db.transaction(async (tx) => {
    try {
      const insertedList = await tx
        .insert(perfumes)
        .values({
          organizationId,
          name: input.name.trim(),
          code: input.code.trim(),
          extraPrice: input.extraPrice ?? 0,
          isActive: input.isActive ?? true,
          createdBy: actorUserId,
          updatedBy: actorUserId,
        })
        .returning()
      const row = insertedList[0]
      if (!row) throw new RepositoryError('conflict', 'Parfum gagal disimpan')
      const created = mapPerfume(row)
      await writeAuditLog({
        executor: tx,
        organizationId,
        actor,
        action: 'create',
        entityType: 'perfume' as AuditEntityTypeDTO,
        entityId: created.id,
        afterData: snapshot(created),
      })
      return created
    } catch (error) {
      return throwIfConflictConstraint({ error, message: 'Kode parfum sudah dipakai' })
    }
  })
}

export async function updatePerfume({
  db,
  organizationId,
  perfumeId,
  input,
  actor,
}: {
  db: Database
  organizationId: string
  perfumeId: string
  input: UpdatePerfumeInput
  actor?: AuditActor | undefined
}): Promise<PerfumeDTO | null> {
  const actorUserId = actorUserIdOf({ actor })
  return db.transaction(async (tx) => {
    const current = await tx.query.perfumes.findFirst({
      where: and(
        eq(perfumes.organizationId, organizationId),
        eq(perfumes.id, perfumeId),
        isNull(perfumes.deletedAt),
      ),
    })
    if (!current) return null

    const patch: Partial<typeof perfumes.$inferInsert> = { updatedBy: actorUserId }
    if (input.name !== undefined) patch.name = input.name.trim()
    if (input.code !== undefined) patch.code = input.code.trim()
    if (input.extraPrice !== undefined) patch.extraPrice = input.extraPrice
    if (input.isActive !== undefined) patch.isActive = input.isActive

    try {
      const updatedList = await tx
        .update(perfumes)
        .set(patch)
        .where(and(eq(perfumes.organizationId, organizationId), eq(perfumes.id, perfumeId)))
        .returning()
      const row = updatedList[0]
      if (!row) return null
      const updated = mapPerfume(row)
      await writeAuditLog({
        executor: tx,
        organizationId,
        actor,
        action: 'update',
        entityType: 'perfume' as AuditEntityTypeDTO,
        entityId: perfumeId,
        beforeData: snapshot(mapPerfume(current)),
        afterData: snapshot(updated),
      })
      return updated
    } catch (error) {
      return throwIfConflictConstraint({ error, message: 'Kode parfum sudah dipakai' })
    }
  })
}

export async function softDeletePerfume({
  db,
  organizationId,
  perfumeId,
  actor,
}: {
  db: Database
  organizationId: string
  perfumeId: string
  actor?: AuditActor | undefined
}): Promise<DeleteResult> {
  const actorUserId = actorUserIdOf({ actor })
  return db.transaction(async (tx) => {
    const current = await tx.query.perfumes.findFirst({
      where: and(
        eq(perfumes.organizationId, organizationId),
        eq(perfumes.id, perfumeId),
        isNull(perfumes.deletedAt),
      ),
    })
    if (!current) return 'missing'
    const deletedList = await tx
      .update(perfumes)
      .set({ deletedAt: new Date(), isActive: false, updatedBy: actorUserId })
      .where(and(eq(perfumes.organizationId, organizationId), eq(perfumes.id, perfumeId)))
      .returning({ id: perfumes.id })
    if (!deletedList[0]) return 'missing'
    await writeAuditLog({
      executor: tx,
      organizationId,
      actor,
      action: 'delete',
      entityType: 'perfume' as AuditEntityTypeDTO,
      entityId: perfumeId,
      beforeData: snapshot(mapPerfume(current)),
    })
    return 'deleted'
  })
}

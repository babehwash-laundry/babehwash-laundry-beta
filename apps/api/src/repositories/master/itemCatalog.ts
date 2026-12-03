import type {
  CreateItemCatalogInputDTO,
  ItemCatalogDTO,
  PaginationParamsDTO,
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
import { itemCatalog } from '../../db/schema'
import type { AuditActor, DeleteResult } from '../../db/types'
import { RepositoryError } from '../../http/errors'
import { mapItemCatalog } from './mapMaster'

export type ItemCatalogPage = {
  items: ItemCatalogDTO[]
  page: number
  pageSize: number
  total: number
}

export type UpdateItemCatalogInput = Partial<CreateItemCatalogInputDTO>

function snapshot(item: ItemCatalogDTO): Record<string, unknown> {
  return { ...item }
}

export async function findItemCatalogList({
  db,
  organizationId,
  query,
}: {
  db: Database
  organizationId: string
  query: PaginationParamsDTO
}): Promise<ItemCatalogPage> {
  const page = query.page
  const pageSize = query.pageSize
  const offset = (page - 1) * pageSize
  const filterList: SQL[] = [
    eq(itemCatalog.organizationId, organizationId),
    isNull(itemCatalog.deletedAt),
  ]
  const search = query.search?.trim()
  if (search && search.length > 0) {
    const pattern = `%${escapeLikePattern(search)}%`
    filterList.push(
      or(
        ilike(itemCatalog.name, pattern),
        ilike(itemCatalog.sku, pattern),
        ilike(itemCatalog.category, pattern),
      )!,
    )
  }
  const where = and(...filterList)
  const [rowList, countRowList] = await Promise.all([
    db.query.itemCatalog.findMany({
      where,
      orderBy: [asc(itemCatalog.name), asc(itemCatalog.id)],
      limit: pageSize,
      offset,
    }),
    db.select({ total: count() }).from(itemCatalog).where(where),
  ])
  return {
    items: rowList.map(mapItemCatalog),
    page,
    pageSize,
    total: totalOf(countRowList),
  }
}

export async function findItemCatalogById({
  db,
  organizationId,
  itemCatalogId,
}: {
  db: Database
  organizationId: string
  itemCatalogId: string
}): Promise<ItemCatalogDTO | null> {
  const row = await db.query.itemCatalog.findFirst({
    where: and(
      eq(itemCatalog.organizationId, organizationId),
      eq(itemCatalog.id, itemCatalogId),
      isNull(itemCatalog.deletedAt),
    ),
  })
  return row ? mapItemCatalog(row) : null
}

export async function createItemCatalog({
  db,
  organizationId,
  input,
  actor,
}: {
  db: Database
  organizationId: string
  input: CreateItemCatalogInputDTO
  actor?: AuditActor | undefined
}): Promise<ItemCatalogDTO> {
  const actorUserId = actorUserIdOf({ actor })
  return db.transaction(async (tx) => {
    try {
      const insertedList = await tx
        .insert(itemCatalog)
        .values({
          organizationId,
          name: input.name.trim(),
          sku: input.sku.trim(),
          category: input.category?.trim() || null,
          isActive: input.isActive ?? true,
          createdBy: actorUserId,
          updatedBy: actorUserId,
        })
        .returning()
      const row = insertedList[0]
      if (!row) throw new RepositoryError('conflict', 'Item katalog gagal disimpan')
      const created = mapItemCatalog(row)
      await writeAuditLog({
        executor: tx,
        organizationId,
        actor,
        action: 'create',
        entityType: 'item_catalog' as AuditEntityTypeDTO,
        entityId: created.id,
        afterData: snapshot(created),
      })
      return created
    } catch (error) {
      return throwIfConflictConstraint({ error, message: 'SKU item sudah dipakai' })
    }
  })
}

export async function updateItemCatalog({
  db,
  organizationId,
  itemCatalogId,
  input,
  actor,
}: {
  db: Database
  organizationId: string
  itemCatalogId: string
  input: UpdateItemCatalogInput
  actor?: AuditActor | undefined
}): Promise<ItemCatalogDTO | null> {
  const actorUserId = actorUserIdOf({ actor })
  return db.transaction(async (tx) => {
    const current = await tx.query.itemCatalog.findFirst({
      where: and(
        eq(itemCatalog.organizationId, organizationId),
        eq(itemCatalog.id, itemCatalogId),
        isNull(itemCatalog.deletedAt),
      ),
    })
    if (!current) return null

    const patch: Partial<typeof itemCatalog.$inferInsert> = { updatedBy: actorUserId }
    if (input.name !== undefined) patch.name = input.name.trim()
    if (input.sku !== undefined) patch.sku = input.sku.trim()
    if (input.category !== undefined) patch.category = input.category?.trim() || null
    if (input.isActive !== undefined) patch.isActive = input.isActive

    try {
      const updatedList = await tx
        .update(itemCatalog)
        .set(patch)
        .where(
          and(eq(itemCatalog.organizationId, organizationId), eq(itemCatalog.id, itemCatalogId)),
        )
        .returning()
      const row = updatedList[0]
      if (!row) return null
      const updated = mapItemCatalog(row)
      await writeAuditLog({
        executor: tx,
        organizationId,
        actor,
        action: 'update',
        entityType: 'item_catalog' as AuditEntityTypeDTO,
        entityId: itemCatalogId,
        beforeData: snapshot(mapItemCatalog(current)),
        afterData: snapshot(updated),
      })
      return updated
    } catch (error) {
      return throwIfConflictConstraint({ error, message: 'SKU item sudah dipakai' })
    }
  })
}

export async function softDeleteItemCatalog({
  db,
  organizationId,
  itemCatalogId,
  actor,
}: {
  db: Database
  organizationId: string
  itemCatalogId: string
  actor?: AuditActor | undefined
}): Promise<DeleteResult> {
  const actorUserId = actorUserIdOf({ actor })
  return db.transaction(async (tx) => {
    const current = await tx.query.itemCatalog.findFirst({
      where: and(
        eq(itemCatalog.organizationId, organizationId),
        eq(itemCatalog.id, itemCatalogId),
        isNull(itemCatalog.deletedAt),
      ),
    })
    if (!current) return 'missing'
    const deletedList = await tx
      .update(itemCatalog)
      .set({ deletedAt: new Date(), isActive: false, updatedBy: actorUserId })
      .where(and(eq(itemCatalog.organizationId, organizationId), eq(itemCatalog.id, itemCatalogId)))
      .returning({ id: itemCatalog.id })
    if (!deletedList[0]) return 'missing'
    await writeAuditLog({
      executor: tx,
      organizationId,
      actor,
      action: 'delete',
      entityType: 'item_catalog' as AuditEntityTypeDTO,
      entityId: itemCatalogId,
      beforeData: snapshot(mapItemCatalog(current)),
    })
    return 'deleted'
  })
}

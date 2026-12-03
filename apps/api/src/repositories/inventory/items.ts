import type {
  CreateInventoryItemInputDTO,
  InventoryItemDTO,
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
import { inventoryItems, outlets } from '../../db/schema'
import type { AuditActor, DeleteResult } from '../../db/types'
import { RepositoryError } from '../../http/errors'
import { mapInventoryItem } from './mapInventory'

export type InventoryItemPage = {
  items: InventoryItemDTO[]
  page: number
  pageSize: number
  total: number
}

export type UpdateInventoryItemInput = Partial<
  Omit<CreateInventoryItemInputDTO, 'outletId' | 'stockQty'>
> & {
  minStockQty?: number
  isActive?: boolean
}

function snapshot(item: InventoryItemDTO): Record<string, unknown> {
  return { ...item }
}

export async function findInventoryItemList({
  db,
  organizationId,
  query,
  outletId,
}: {
  db: Database
  organizationId: string
  query: PaginationParamsDTO
  outletId?: string | undefined
}): Promise<InventoryItemPage> {
  const page = query.page
  const pageSize = query.pageSize
  const offset = (page - 1) * pageSize
  const filterList: SQL[] = [
    eq(inventoryItems.organizationId, organizationId),
    isNull(inventoryItems.deletedAt),
  ]
  if (outletId) filterList.push(eq(inventoryItems.outletId, outletId))

  const search = query.search?.trim()
  if (search && search.length > 0) {
    const pattern = `%${escapeLikePattern(search)}%`
    filterList.push(or(ilike(inventoryItems.name, pattern), ilike(inventoryItems.sku, pattern))!)
  }

  const where = and(...filterList)
  const [rowList, countRowList] = await Promise.all([
    db.query.inventoryItems.findMany({
      where,
      orderBy: [asc(inventoryItems.name), asc(inventoryItems.id)],
      limit: pageSize,
      offset,
    }),
    db.select({ total: count() }).from(inventoryItems).where(where),
  ])

  return {
    items: rowList.map(mapInventoryItem),
    page,
    pageSize,
    total: totalOf(countRowList),
  }
}

export async function findInventoryItemById({
  db,
  organizationId,
  inventoryItemId,
}: {
  db: Database
  organizationId: string
  inventoryItemId: string
}): Promise<InventoryItemDTO | null> {
  const row = await db.query.inventoryItems.findFirst({
    where: and(
      eq(inventoryItems.organizationId, organizationId),
      eq(inventoryItems.id, inventoryItemId),
      isNull(inventoryItems.deletedAt),
    ),
  })
  return row ? mapInventoryItem(row) : null
}

export async function createInventoryItem({
  db,
  organizationId,
  input,
  actor,
}: {
  db: Database
  organizationId: string
  input: CreateInventoryItemInputDTO
  actor?: AuditActor | undefined
}): Promise<InventoryItemDTO> {
  const actorUserId = actorUserIdOf({ actor })
  return db.transaction(async (tx) => {
    const outlet = await tx.query.outlets.findFirst({
      where: and(
        eq(outlets.organizationId, organizationId),
        eq(outlets.id, input.outletId),
        isNull(outlets.deletedAt),
      ),
      columns: { id: true },
    })
    if (!outlet) throw new RepositoryError('not_found', 'Outlet tidak ditemukan')

    try {
      const insertedList = await tx
        .insert(inventoryItems)
        .values({
          organizationId,
          outletId: input.outletId,
          name: input.name.trim(),
          sku: input.sku.trim(),
          unit: input.unit.trim(),
          stockQty: input.stockQty ?? 0,
          minStockQty: input.minStockQty ?? 0,
          isActive: input.isActive ?? true,
          createdBy: actorUserId,
          updatedBy: actorUserId,
        })
        .returning()
      const row = insertedList[0]
      if (!row) throw new RepositoryError('conflict', 'Item inventori gagal disimpan')
      const created = mapInventoryItem(row)
      await writeAuditLog({
        executor: tx,
        organizationId,
        actor,
        action: 'create',
        entityType: 'inventory_item' as AuditEntityTypeDTO,
        entityId: created.id,
        afterData: snapshot(created),
      })
      return created
    } catch (error) {
      if (error instanceof RepositoryError) throw error
      return throwIfConflictConstraint({
        error,
        message: 'SKU inventori sudah dipakai di outlet ini',
      })
    }
  })
}

export async function updateInventoryItem({
  db,
  organizationId,
  inventoryItemId,
  input,
  actor,
}: {
  db: Database
  organizationId: string
  inventoryItemId: string
  input: UpdateInventoryItemInput
  actor?: AuditActor | undefined
}): Promise<InventoryItemDTO | null> {
  const actorUserId = actorUserIdOf({ actor })
  return db.transaction(async (tx) => {
    const current = await tx.query.inventoryItems.findFirst({
      where: and(
        eq(inventoryItems.organizationId, organizationId),
        eq(inventoryItems.id, inventoryItemId),
        isNull(inventoryItems.deletedAt),
      ),
    })
    if (!current) return null

    const patch: Partial<typeof inventoryItems.$inferInsert> = { updatedBy: actorUserId }
    if (input.name !== undefined) patch.name = input.name.trim()
    if (input.sku !== undefined) patch.sku = input.sku.trim()
    if (input.unit !== undefined) patch.unit = input.unit.trim()
    if (input.minStockQty !== undefined) patch.minStockQty = input.minStockQty
    if (input.isActive !== undefined) patch.isActive = input.isActive

    try {
      const updatedList = await tx
        .update(inventoryItems)
        .set(patch)
        .where(
          and(
            eq(inventoryItems.organizationId, organizationId),
            eq(inventoryItems.id, inventoryItemId),
          ),
        )
        .returning()
      const row = updatedList[0]
      if (!row) return null
      const updated = mapInventoryItem(row)
      await writeAuditLog({
        executor: tx,
        organizationId,
        actor,
        action: 'update',
        entityType: 'inventory_item' as AuditEntityTypeDTO,
        entityId: inventoryItemId,
        beforeData: snapshot(mapInventoryItem(current)),
        afterData: snapshot(updated),
      })
      return updated
    } catch (error) {
      return throwIfConflictConstraint({
        error,
        message: 'SKU inventori sudah dipakai di outlet ini',
      })
    }
  })
}

export async function softDeleteInventoryItem({
  db,
  organizationId,
  inventoryItemId,
  actor,
}: {
  db: Database
  organizationId: string
  inventoryItemId: string
  actor?: AuditActor | undefined
}): Promise<DeleteResult> {
  const actorUserId = actorUserIdOf({ actor })
  return db.transaction(async (tx) => {
    const current = await tx.query.inventoryItems.findFirst({
      where: and(
        eq(inventoryItems.organizationId, organizationId),
        eq(inventoryItems.id, inventoryItemId),
        isNull(inventoryItems.deletedAt),
      ),
    })
    if (!current) return 'missing'
    const deletedList = await tx
      .update(inventoryItems)
      .set({ deletedAt: new Date(), isActive: false, updatedBy: actorUserId })
      .where(
        and(
          eq(inventoryItems.organizationId, organizationId),
          eq(inventoryItems.id, inventoryItemId),
        ),
      )
      .returning({ id: inventoryItems.id })
    if (!deletedList[0]) return 'missing'
    await writeAuditLog({
      executor: tx,
      organizationId,
      actor,
      action: 'delete',
      entityType: 'inventory_item' as AuditEntityTypeDTO,
      entityId: inventoryItemId,
      beforeData: snapshot(mapInventoryItem(current)),
    })
    return 'deleted'
  })
}

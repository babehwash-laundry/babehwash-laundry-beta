import type {
  InventoryAdjustmentInputDTO,
  InventoryItemDTO,
  InventoryMovementDTO,
} from '@babehwash-laundry-beta/shared/contracts'
import type { AuditEntityTypeDTO } from '@babehwash-laundry-beta/shared/contracts'
import { and, eq, isNull, sql } from 'drizzle-orm'
import type { Database } from '../../db/client'
import { actorUserIdOf, writeAuditLog } from '../../db/repository-helpers'
import { inventoryItems, inventoryMovements } from '../../db/schema'
import type { AuditActor } from '../../db/types'
import { RepositoryError } from '../../http/errors'
import { computeAdjustedStockQty, mapInventoryItem, mapInventoryMovement } from './mapInventory'

export type InventoryAdjustmentResult = {
  item: InventoryItemDTO
  movement: InventoryMovementDTO
}

/**
 * Applies a restock or manual_adjust ledger movement and updates stockQty atomically.
 * Rejects adjustments that would drive stock below zero.
 */
export async function applyInventoryAdjustment({
  db,
  organizationId,
  input,
  actor,
}: {
  db: Database
  organizationId: string
  input: InventoryAdjustmentInputDTO
  actor?: AuditActor | undefined
}): Promise<InventoryAdjustmentResult> {
  const actorUserId = actorUserIdOf({ actor })

  return db.transaction(async (tx) => {
    const lockedList = await tx.execute(sql`
      SELECT id, organization_id, outlet_id, name, sku, unit, stock_qty, min_stock_qty,
             is_active, created_by, updated_by, created_at, updated_at, deleted_at
      FROM inventory_items
      WHERE organization_id = ${organizationId}::uuid
        AND id = ${input.inventoryItemId}::uuid
        AND deleted_at IS NULL
      FOR UPDATE
    `)
    const locked = lockedList[0] as
      | {
          id: string
          organization_id: string
          outlet_id: string
          name: string
          sku: string
          unit: string
          stock_qty: number
          min_stock_qty: number
          is_active: boolean
          created_by: string | null
          updated_by: string | null
          created_at: Date | string
          updated_at: Date | string
          deleted_at: Date | string | null
        }
      | undefined

    if (!locked) throw new RepositoryError('not_found', 'Item inventori tidak ditemukan')

    if (input.movementType === 'restock' && input.quantity < 0) {
      throw new RepositoryError('conflict', 'Restock harus menambah stok (kuantitas positif)')
    }

    let nextStock: number
    try {
      nextStock = computeAdjustedStockQty({
        currentStockQty: Number(locked.stock_qty),
        quantity: input.quantity,
      })
    } catch {
      throw new RepositoryError('conflict', 'Stok tidak mencukupi untuk penyesuaian ini')
    }

    const movementList = await tx
      .insert(inventoryMovements)
      .values({
        organizationId,
        outletId: locked.outlet_id,
        inventoryItemId: input.inventoryItemId,
        orderId: null,
        movementType: input.movementType,
        quantity: input.quantity,
        note: input.note?.trim() || null,
        createdBy: actorUserId,
      })
      .returning()
    const movementRow = movementList[0]
    if (!movementRow) throw new RepositoryError('conflict', 'Mutasi stok gagal dicatat')

    const updatedItemList = await tx
      .update(inventoryItems)
      .set({ stockQty: nextStock, updatedBy: actorUserId })
      .where(
        and(
          eq(inventoryItems.organizationId, organizationId),
          eq(inventoryItems.id, input.inventoryItemId),
          isNull(inventoryItems.deletedAt),
        ),
      )
      .returning()
    const itemRow = updatedItemList[0]
    if (!itemRow) throw new RepositoryError('not_found', 'Item inventori tidak ditemukan')

    const item = mapInventoryItem(itemRow)
    const movement = mapInventoryMovement(movementRow)

    await writeAuditLog({
      executor: tx,
      organizationId,
      actor,
      action: 'update',
      entityType: 'inventory_item' as AuditEntityTypeDTO,
      entityId: item.id,
      beforeData: {
        stockQty: Number(locked.stock_qty),
      },
      afterData: {
        stockQty: item.stockQty,
      },
      metadata: {
        movementType: input.movementType,
        quantity: input.quantity,
        movementId: movement.id,
        note: input.note ?? null,
      },
    })

    return { item, movement }
  })
}

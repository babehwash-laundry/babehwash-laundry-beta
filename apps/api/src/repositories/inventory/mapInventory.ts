import type {
  InventoryItemDTO,
  InventoryMovementDTO,
  ServiceInventoryUsageDTO,
} from '@babehwash-laundry-beta/shared/contracts'
import type { InventoryItemRowDTO, InventoryMovementRowDTO } from '../../db/schema'
import { serviceInventoryUsages } from '../../db/schema'

type ServiceInventoryUsageRowDTO = typeof serviceInventoryUsages.$inferSelect

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : String(value)
}

export function mapInventoryItem(row: InventoryItemRowDTO): InventoryItemDTO {
  return {
    id: row.id,
    organizationId: row.organizationId,
    outletId: row.outletId,
    name: row.name,
    sku: row.sku,
    unit: row.unit,
    stockQty: row.stockQty,
    minStockQty: row.minStockQty,
    isActive: row.isActive,
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
  }
}

export function mapServiceInventoryUsage(
  row: ServiceInventoryUsageRowDTO,
): ServiceInventoryUsageDTO {
  return {
    id: row.id,
    serviceId: row.serviceId,
    inventoryItemId: row.inventoryItemId,
    qtyPerUnit: row.qtyPerUnit,
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
  }
}

export function mapInventoryMovement(row: InventoryMovementRowDTO): InventoryMovementDTO {
  return {
    id: row.id,
    organizationId: row.organizationId,
    outletId: row.outletId,
    inventoryItemId: row.inventoryItemId,
    orderId: row.orderId ?? null,
    movementType: row.movementType,
    quantity: row.quantity,
    note: row.note ?? null,
    createdBy: row.createdBy ?? null,
    createdAt: toIso(row.createdAt),
  }
}

/**
 * Computes next stock after a manual restock/adjust movement.
 * Throws when the resulting quantity would go below zero.
 */
export function computeAdjustedStockQty({
  currentStockQty,
  quantity,
}: {
  currentStockQty: number
  quantity: number
}): number {
  const next = currentStockQty + quantity
  if (next < 0) {
    throw new Error('Stok tidak mencukupi untuk penyesuaian ini')
  }
  return next
}

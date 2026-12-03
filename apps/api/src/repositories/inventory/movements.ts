import type {
  InventoryMovementDTO,
  PaginationParamsDTO,
} from '@babehwash-laundry-beta/shared/contracts'
import { and, count, desc, eq, type SQL } from 'drizzle-orm'
import type { Database } from '../../db/client'
import { totalOf } from '../../db/repository-helpers'
import { inventoryMovements } from '../../db/schema'
import { mapInventoryMovement } from './mapInventory'

export type InventoryMovementPage = {
  items: InventoryMovementDTO[]
  page: number
  pageSize: number
  total: number
}

/** Lists inventory movement ledger rows with optional outlet/item filters. */
export async function findInventoryMovementList({
  db,
  organizationId,
  query,
  outletId,
  inventoryItemId,
}: {
  db: Database
  organizationId: string
  query: PaginationParamsDTO
  outletId?: string | undefined
  inventoryItemId?: string | undefined
}): Promise<InventoryMovementPage> {
  const page = query.page
  const pageSize = query.pageSize
  const offset = (page - 1) * pageSize
  const filterList: SQL[] = [eq(inventoryMovements.organizationId, organizationId)]
  if (outletId) filterList.push(eq(inventoryMovements.outletId, outletId))
  if (inventoryItemId) {
    filterList.push(eq(inventoryMovements.inventoryItemId, inventoryItemId))
  }

  const where = and(...filterList)
  const [rowList, countRowList] = await Promise.all([
    db.query.inventoryMovements.findMany({
      where,
      orderBy: [desc(inventoryMovements.createdAt), desc(inventoryMovements.id)],
      limit: pageSize,
      offset,
    }),
    db.select({ total: count() }).from(inventoryMovements).where(where),
  ])

  return {
    items: rowList.map(mapInventoryMovement),
    page,
    pageSize,
    total: totalOf(countRowList),
  }
}

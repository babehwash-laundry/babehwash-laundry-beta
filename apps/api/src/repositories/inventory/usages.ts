import type {
  PaginationParamsDTO,
  ServiceInventoryUsageDTO,
  UpsertServiceInventoryUsageInputDTO,
} from '@babehwash-laundry-beta/shared/contracts'
import type { AuditEntityTypeDTO } from '@babehwash-laundry-beta/shared/contracts'
import { and, asc, count, eq, inArray, type SQL } from 'drizzle-orm'
import type { Database } from '../../db/client'
import { throwIfConflictConstraint, totalOf, writeAuditLog } from '../../db/repository-helpers'
import { inventoryItems, serviceInventoryUsages, services } from '../../db/schema'
import type { AuditActor, DeleteResult } from '../../db/types'
import { RepositoryError } from '../../http/errors'
import { mapServiceInventoryUsage } from './mapInventory'

export type ServiceInventoryUsagePage = {
  items: ServiceInventoryUsageDTO[]
  page: number
  pageSize: number
  total: number
}

function snapshot(usage: ServiceInventoryUsageDTO): Record<string, unknown> {
  return { ...usage }
}

export async function findServiceInventoryUsageList({
  db,
  organizationId,
  query,
  serviceId,
}: {
  db: Database
  organizationId: string
  query: PaginationParamsDTO
  serviceId?: string | undefined
}): Promise<ServiceInventoryUsagePage> {
  const page = query.page
  const pageSize = query.pageSize
  const offset = (page - 1) * pageSize

  const serviceFilterList: SQL[] = [eq(services.organizationId, organizationId)]
  if (serviceId) serviceFilterList.push(eq(services.id, serviceId))

  const orgServiceList = await db.query.services.findMany({
    where: and(...serviceFilterList),
    columns: { id: true },
  })
  const serviceIdList = orgServiceList.map((row) => row.id)
  if (serviceIdList.length === 0) {
    return { items: [], page, pageSize, total: 0 }
  }

  const where = and(inArray(serviceInventoryUsages.serviceId, serviceIdList))
  const [rowList, countRowList] = await Promise.all([
    db.query.serviceInventoryUsages.findMany({
      where,
      orderBy: [asc(serviceInventoryUsages.serviceId), asc(serviceInventoryUsages.id)],
      limit: pageSize,
      offset,
    }),
    db.select({ total: count() }).from(serviceInventoryUsages).where(where),
  ])

  return {
    items: rowList.map(mapServiceInventoryUsage),
    page,
    pageSize,
    total: totalOf(countRowList),
  }
}

export async function upsertServiceInventoryUsage({
  db,
  organizationId,
  input,
  actor,
}: {
  db: Database
  organizationId: string
  input: UpsertServiceInventoryUsageInputDTO
  actor?: AuditActor | undefined
}): Promise<ServiceInventoryUsageDTO> {
  return db.transaction(async (tx) => {
    const service = await tx.query.services.findFirst({
      where: and(eq(services.organizationId, organizationId), eq(services.id, input.serviceId)),
      columns: { id: true },
    })
    if (!service) throw new RepositoryError('not_found', 'Layanan tidak ditemukan')

    const inventoryItem = await tx.query.inventoryItems.findFirst({
      where: and(
        eq(inventoryItems.organizationId, organizationId),
        eq(inventoryItems.id, input.inventoryItemId),
      ),
      columns: { id: true },
    })
    if (!inventoryItem) throw new RepositoryError('not_found', 'Item inventori tidak ditemukan')

    try {
      const existing = await tx.query.serviceInventoryUsages.findFirst({
        where: and(
          eq(serviceInventoryUsages.serviceId, input.serviceId),
          eq(serviceInventoryUsages.inventoryItemId, input.inventoryItemId),
        ),
      })

      if (existing) {
        const updatedList = await tx
          .update(serviceInventoryUsages)
          .set({ qtyPerUnit: input.qtyPerUnit })
          .where(eq(serviceInventoryUsages.id, existing.id))
          .returning()
        const row = updatedList[0]
        if (!row) throw new RepositoryError('conflict', 'Resep inventori gagal diperbarui')
        const updated = mapServiceInventoryUsage(row)
        await writeAuditLog({
          executor: tx,
          organizationId,
          actor,
          action: 'update',
          entityType: 'service_inventory_usage' as AuditEntityTypeDTO,
          entityId: updated.id,
          beforeData: snapshot(mapServiceInventoryUsage(existing)),
          afterData: snapshot(updated),
        })
        return updated
      }

      const insertedList = await tx
        .insert(serviceInventoryUsages)
        .values({
          serviceId: input.serviceId,
          inventoryItemId: input.inventoryItemId,
          qtyPerUnit: input.qtyPerUnit,
        })
        .returning()
      const row = insertedList[0]
      if (!row) throw new RepositoryError('conflict', 'Resep inventori gagal disimpan')
      const created = mapServiceInventoryUsage(row)
      await writeAuditLog({
        executor: tx,
        organizationId,
        actor,
        action: 'create',
        entityType: 'service_inventory_usage' as AuditEntityTypeDTO,
        entityId: created.id,
        afterData: snapshot(created),
      })
      return created
    } catch (error) {
      if (error instanceof RepositoryError) throw error
      return throwIfConflictConstraint({ error, message: 'Resep inventori gagal disimpan' })
    }
  })
}

export async function deleteServiceInventoryUsage({
  db,
  organizationId,
  usageId,
  actor,
}: {
  db: Database
  organizationId: string
  usageId: string
  actor?: AuditActor | undefined
}): Promise<DeleteResult> {
  return db.transaction(async (tx) => {
    const current = await tx.query.serviceInventoryUsages.findFirst({
      where: eq(serviceInventoryUsages.id, usageId),
      with: {
        service: { columns: { organizationId: true } },
      },
    })
    if (!current || current.service?.organizationId !== organizationId) return 'missing'

    const deletedList = await tx
      .delete(serviceInventoryUsages)
      .where(eq(serviceInventoryUsages.id, usageId))
      .returning()
    if (!deletedList[0]) return 'missing'

    await writeAuditLog({
      executor: tx,
      organizationId,
      actor,
      action: 'delete',
      entityType: 'service_inventory_usage' as AuditEntityTypeDTO,
      entityId: usageId,
      beforeData: snapshot(mapServiceInventoryUsage(current)),
    })
    return 'deleted'
  })
}

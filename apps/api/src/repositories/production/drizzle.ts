import type {
  AuditEntityTypeDTO,
  OrderItemDTO,
  ProductionQueueItemDTO,
  ProductionStageDTO,
} from '@babehwash-laundry-beta/shared/contracts'
import { and, asc, count, eq, ilike, inArray, isNull, or } from 'drizzle-orm'
import type { Database } from '../../db/client'
import {
  actorUserIdOf,
  escapeLikePattern,
  totalOf,
  writeAuditLog,
} from '../../db/repository-helpers'
import { customers, orders, productionStageLogs } from '../../db/schema'
import { RepositoryError } from '../../http/errors'
import { mergeRequiredStages, nextProductionOrderStatus, splitStageProgress } from './helpers'
import type {
  ProductionLookupLineDTO,
  ProductionLookupResultDTO,
  ProductionQueuePage,
  ProductionRepository,
  ProductionStageLogDTO,
} from './types'

type OrderWithRelations = {
  id: string
  organizationId: string
  outletId: string
  orderNumber: string
  status: ProductionLookupResultDTO['status']
  qrCodePayload: string
  rackCode: string | null
  createdAt: Date
  customer: { fullName: string; whatsappNumber: string } | null
  lines: Array<{
    id: string
    serviceId: string
    serviceName: string
    workflowSteps: string[]
    items: Array<{
      id: string
      orderLineId: string
      itemCatalogId: string | null
      name: string
      sku: string | null
      photoObjectKey: string | null
      notes: string | null
    }>
  }>
  productionLogs: Array<{
    stage: ProductionStageDTO
    completedBy: string | null
    completedAt: Date
    rackCode: string | null
    completedByUser: { fullName: string | null } | null
  }>
}

function toItemDTO(item: OrderWithRelations['lines'][number]['items'][number]): OrderItemDTO {
  return {
    id: item.id,
    orderLineId: item.orderLineId,
    itemCatalogId: item.itemCatalogId,
    name: item.name,
    sku: item.sku,
    photoObjectKey: item.photoObjectKey,
    notes: item.notes,
  }
}

function toLookup(order: OrderWithRelations): ProductionLookupResultDTO {
  const lines: ProductionLookupLineDTO[] = order.lines.map((line) => ({
    id: line.id,
    serviceId: line.serviceId,
    serviceName: line.serviceName,
    workflowSteps: line.workflowSteps as ProductionStageDTO[],
    items: line.items.map(toItemDTO),
  }))
  const requiredStages = mergeRequiredStages(lines.map((line) => line.workflowSteps))
  const stageLogs: ProductionStageLogDTO[] = order.productionLogs
    .map((log) => ({
      stage: log.stage,
      completedBy: log.completedBy,
      completedByName: log.completedByUser?.fullName ?? null,
      completedAt: log.completedAt.toISOString(),
      rackCode: log.rackCode,
    }))
    .sort((left, right) => left.completedAt.localeCompare(right.completedAt))
  const progress = splitStageProgress({
    requiredStages,
    completedStages: stageLogs.map((log) => log.stage),
  })

  return {
    orderId: order.id,
    orderNumber: order.orderNumber,
    outletId: order.outletId,
    customerName: order.customer?.fullName ?? '',
    customerWhatsapp: order.customer?.whatsappNumber ?? '',
    status: order.status,
    qrCodePayload: order.qrCodePayload,
    rackCode: order.rackCode,
    requiredStages,
    completedStages: progress.completedStages,
    remainingStages: progress.remainingStages,
    stageLogs,
    lines,
    createdAt: order.createdAt.toISOString(),
  }
}

async function loadOrderDetail({
  db,
  organizationId,
  orderId,
}: {
  db: Database
  organizationId: string
  orderId: string
}): Promise<OrderWithRelations | null> {
  const order = await db.query.orders.findFirst({
    where: and(
      eq(orders.id, orderId),
      eq(orders.organizationId, organizationId),
      isNull(orders.deletedAt),
    ),
    with: {
      customer: {
        columns: { fullName: true, whatsappNumber: true },
      },
      lines: {
        with: {
          items: true,
        },
      },
      productionLogs: {
        with: {
          completedByUser: {
            columns: { fullName: true },
          },
        },
      },
    },
  })

  return (order as OrderWithRelations | undefined) ?? null
}

const auditEntity = 'production_stage' as AuditEntityTypeDTO

type ProductionQueueRow = {
  id: string
  orderNumber: string
  outletId: string
  status: ProductionQueueItemDTO['status']
  rackCode: string | null
  createdAt: Date
  customer: { fullName: string } | null
  lines: Array<{ workflowSteps: string[] }>
  productionLogs: Array<{ stage: ProductionStageDTO }>
}

/** Creates a Drizzle-backed production repository under organization scope. */
export function createDrizzleProductionRepository(db: Database): ProductionRepository {
  return {
    async listQueue({ organizationId, params }): Promise<ProductionQueuePage> {
      const page = params.page
      const pageSize = params.pageSize
      const search = params.search?.trim()
      const activeStatusList = ['received', 'in_production', 'ready', 'out_for_delivery'] as const

      const filters = [
        eq(orders.organizationId, organizationId),
        isNull(orders.deletedAt),
        inArray(orders.status, [...activeStatusList]),
      ]
      if (params.outletId) {
        filters.push(eq(orders.outletId, params.outletId))
      }
      if (search) {
        const pattern = `%${escapeLikePattern(search)}%`
        const matchingCustomers = await db.query.customers.findMany({
          where: and(
            eq(customers.organizationId, organizationId),
            ilike(customers.fullName, pattern),
          ),
          columns: { id: true },
        })
        const customerIds = matchingCustomers.map((customer) => customer.id)
        const searchFilters = [
          ilike(orders.orderNumber, pattern),
          ilike(orders.qrCodePayload, pattern),
        ]
        if (customerIds.length > 0) {
          searchFilters.push(inArray(orders.customerId, customerIds))
        }
        filters.push(or(...searchFilters)!)
      }

      const whereClause = and(...filters)
      const offset = (page - 1) * pageSize

      const [totalRowList, rowList] = await Promise.all([
        db.select({ total: count() }).from(orders).where(whereClause),
        db.query.orders.findMany({
          where: whereClause,
          orderBy: [asc(orders.createdAt)],
          limit: pageSize,
          offset,
          columns: {
            id: true,
            orderNumber: true,
            outletId: true,
            status: true,
            rackCode: true,
            createdAt: true,
          },
          with: {
            customer: {
              columns: { fullName: true },
            },
            lines: {
              columns: { workflowSteps: true },
            },
            productionLogs: {
              columns: { stage: true },
            },
          },
        }),
      ])

      const items: ProductionQueueItemDTO[] = (rowList as ProductionQueueRow[]).map((row) => {
        const requiredStages = mergeRequiredStages(row.lines.map((line) => line.workflowSteps))
        const progress = splitStageProgress({
          requiredStages,
          completedStages: row.productionLogs.map((log) => log.stage),
        })
        return {
          orderId: row.id,
          orderNumber: row.orderNumber,
          outletId: row.outletId,
          customerName: row.customer?.fullName ?? '',
          status: row.status,
          completedStages: progress.completedStages,
          remainingStages: progress.remainingStages,
          rackCode: row.rackCode,
          createdAt: row.createdAt.toISOString(),
        }
      })

      return {
        items,
        page,
        pageSize,
        total: totalOf(totalRowList),
      }
    },

    async lookupOrder({ organizationId, qrOrOrderNumber, outletId }) {
      const needle = qrOrOrderNumber.trim()
      const filters = [
        eq(orders.organizationId, organizationId),
        isNull(orders.deletedAt),
        or(eq(orders.orderNumber, needle), eq(orders.qrCodePayload, needle)),
      ]
      if (outletId) {
        filters.push(eq(orders.outletId, outletId))
      }

      const found = await db.query.orders.findFirst({
        where: and(...filters),
        columns: { id: true },
      })
      if (!found) return null

      const detail = await loadOrderDetail({ db, organizationId, orderId: found.id })
      return detail ? toLookup(detail) : null
    },

    async completeStage({ organizationId, payload, actor }) {
      return db.transaction(async (tx) => {
        const order = await tx.query.orders.findFirst({
          where: and(
            eq(orders.id, payload.orderId),
            eq(orders.organizationId, organizationId),
            isNull(orders.deletedAt),
          ),
          with: {
            lines: {
              columns: { workflowSteps: true },
            },
            productionLogs: {
              columns: { stage: true },
            },
          },
        })

        if (!order) {
          throw new RepositoryError('not_found', 'Order produksi tidak ditemukan')
        }
        if (
          order.status === 'voided' ||
          order.status === 'void_pending' ||
          order.status === 'completed'
        ) {
          throw new RepositoryError('conflict', 'Order tidak dapat diproses di produksi')
        }

        const requiredStages = mergeRequiredStages(order.lines.map((line) => line.workflowSteps))
        if (!requiredStages.includes(payload.stage)) {
          throw new RepositoryError('conflict', 'Tahapan tidak termasuk workflow layanan order ini')
        }
        if (order.productionLogs.some((log) => log.stage === payload.stage)) {
          throw new RepositoryError('conflict', 'Tahapan produksi sudah dicentang')
        }

        const rackCode =
          payload.stage === 'rak_penyimpanan' ? (payload.rackCode?.trim() ?? null) : null
        if (payload.stage === 'rak_penyimpanan' && !rackCode) {
          throw new RepositoryError('conflict', 'Kode rak wajib diisi pada tahap rak penyimpanan')
        }

        const actorUserId = actorUserIdOf({ actor })
        const completedAt = new Date()

        try {
          await tx.insert(productionStageLogs).values({
            orderId: order.id,
            stage: payload.stage,
            completedBy: actorUserId,
            completedAt,
            rackCode,
          })
        } catch {
          throw new RepositoryError('conflict', 'Tahapan produksi sudah dicentang')
        }

        const completedStages = [
          ...order.productionLogs.map((log) => log.stage),
          payload.stage,
        ] as ProductionStageDTO[]
        const progress = splitStageProgress({ requiredStages, completedStages })
        const nextStatus = nextProductionOrderStatus({
          currentStatus: order.status,
          remainingAfterCheck: progress.remainingStages,
        })

        await tx
          .update(orders)
          .set({
            status: nextStatus,
            rackCode: rackCode ?? order.rackCode,
            updatedBy: actorUserId,
            updatedAt: completedAt,
          })
          .where(eq(orders.id, order.id))

        const detail = await loadOrderDetail({
          db: tx as unknown as Database,
          organizationId,
          orderId: order.id,
        })
        if (!detail) {
          throw new RepositoryError('not_found', 'Order produksi tidak ditemukan')
        }

        await writeAuditLog({
          executor: tx,
          organizationId,
          actor,
          action: 'update',
          entityType: auditEntity,
          entityId: order.id,
          beforeData: {
            status: order.status,
            rackCode: order.rackCode,
          },
          afterData: {
            status: nextStatus,
            rackCode: rackCode ?? order.rackCode,
            stage: payload.stage,
          },
          metadata: {
            orderNumber: detail.orderNumber,
          },
        })
        return toLookup(detail)
      })
    },
  }
}

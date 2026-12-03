import type {
  OrderItemDTO,
  ProductionQueueItemDTO,
  ProductionStageDTO,
} from '@babehwash-laundry-beta/shared/contracts'
import { and, asc, count, eq, ilike, inArray, isNull, or } from 'drizzle-orm'
import type { Database } from '../../db/client'
import { actorUserIdOf, escapeLikePattern, totalOf } from '../../db/repository-helpers'
import { customers, orderLines, orders, productionStageLogs } from '../../db/schema'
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
        filters.push(
          or(
            ilike(orders.orderNumber, pattern),
            ilike(orders.qrCodePayload, pattern),
            ilike(customers.fullName, pattern),
          )!,
        )
      }

      const whereClause = and(...filters)
      const offset = (page - 1) * pageSize

      const totalRowList = await db
        .select({ total: count() })
        .from(orders)
        .leftJoin(customers, eq(customers.id, orders.customerId))
        .where(whereClause)

      const rowList = await db
        .select({
          id: orders.id,
          orderNumber: orders.orderNumber,
          outletId: orders.outletId,
          status: orders.status,
          rackCode: orders.rackCode,
          createdAt: orders.createdAt,
          customerName: customers.fullName,
        })
        .from(orders)
        .leftJoin(customers, eq(customers.id, orders.customerId))
        .where(whereClause)
        .orderBy(asc(orders.createdAt))
        .limit(pageSize)
        .offset(offset)

      if (rowList.length === 0) {
        return { items: [], page, pageSize, total: totalOf(totalRowList) }
      }

      const orderIdList = rowList.map((row) => row.id)
      const lineList = await db.query.orderLines.findMany({
        where: inArray(orderLines.orderId, orderIdList),
        columns: { orderId: true, workflowSteps: true },
      })
      const logList = await db.query.productionStageLogs.findMany({
        where: inArray(productionStageLogs.orderId, orderIdList),
        columns: { orderId: true, stage: true },
      })

      const linesByOrder = new Map<string, string[][]>()
      for (const line of lineList) {
        const current = linesByOrder.get(line.orderId) ?? []
        current.push(line.workflowSteps)
        linesByOrder.set(line.orderId, current)
      }

      const logsByOrder = new Map<string, ProductionStageDTO[]>()
      for (const log of logList) {
        const current = logsByOrder.get(log.orderId) ?? []
        current.push(log.stage)
        logsByOrder.set(log.orderId, current)
      }

      const items: ProductionQueueItemDTO[] = rowList.map((row) => {
        const requiredStages = mergeRequiredStages(linesByOrder.get(row.id) ?? [])
        const progress = splitStageProgress({
          requiredStages,
          completedStages: logsByOrder.get(row.id) ?? [],
        })
        return {
          orderId: row.id,
          orderNumber: row.orderNumber,
          outletId: row.outletId,
          customerName: row.customerName ?? '',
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
        return toLookup(detail)
      })
    },
  }
}

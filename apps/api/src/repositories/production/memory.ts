import type {
  OrderItemDTO,
  OrderStatusDTO,
  ProductionCheckInputDTO,
  ProductionQueueItemDTO,
  ProductionStageDTO,
} from '@babehwash-laundry-beta/shared/contracts'
import { RepositoryError } from '../../http/errors'
import {
  isActiveProductionStatus,
  mergeRequiredStages,
  nextProductionOrderStatus,
  splitStageProgress,
} from './helpers'
import type {
  ProductionLookupLineDTO,
  ProductionLookupResultDTO,
  ProductionQueuePage,
  ProductionRepository,
  ProductionStageLogDTO,
} from './types'

export type MemoryProductionOrderSeed = {
  id: string
  organizationId: string
  outletId: string
  orderNumber: string
  qrCodePayload: string
  status: OrderStatusDTO
  customerName: string
  customerWhatsapp: string
  rackCode?: string | null
  createdAt?: string
  lines: Array<{
    id: string
    serviceId: string
    serviceName: string
    workflowSteps: ProductionStageDTO[]
    items?: OrderItemDTO[]
  }>
  stageLogs?: Array<{
    stage: ProductionStageDTO
    completedBy?: string | null
    completedByName?: string | null
    completedAt?: string
    rackCode?: string | null
  }>
}

type MemoryOrderRecord = {
  id: string
  organizationId: string
  outletId: string
  orderNumber: string
  qrCodePayload: string
  status: OrderStatusDTO
  customerName: string
  customerWhatsapp: string
  rackCode: string | null
  createdAt: string
  lines: ProductionLookupLineDTO[]
  stageLogs: ProductionStageLogDTO[]
}

function toLookup(order: MemoryOrderRecord): ProductionLookupResultDTO {
  const requiredStages = mergeRequiredStages(order.lines.map((line) => line.workflowSteps))
  const completedStages = order.stageLogs.map((log) => log.stage)
  const progress = splitStageProgress({ requiredStages, completedStages })

  return {
    orderId: order.id,
    orderNumber: order.orderNumber,
    outletId: order.outletId,
    customerName: order.customerName,
    customerWhatsapp: order.customerWhatsapp,
    status: order.status,
    qrCodePayload: order.qrCodePayload,
    rackCode: order.rackCode,
    requiredStages,
    completedStages: progress.completedStages,
    remainingStages: progress.remainingStages,
    stageLogs: [...order.stageLogs].sort((left, right) =>
      left.completedAt.localeCompare(right.completedAt),
    ),
    lines: order.lines,
    createdAt: order.createdAt,
  }
}

function toQueueItem(order: MemoryOrderRecord): ProductionQueueItemDTO {
  const lookup = toLookup(order)
  return {
    orderId: lookup.orderId,
    orderNumber: lookup.orderNumber,
    outletId: lookup.outletId,
    customerName: lookup.customerName,
    status: lookup.status,
    completedStages: lookup.completedStages,
    remainingStages: lookup.remainingStages,
    rackCode: lookup.rackCode,
    createdAt: lookup.createdAt,
  }
}

/** In-memory production repository for route/unit tests without a live database. */
export function createMemoryProductionRepository(seed?: {
  orders?: MemoryProductionOrderSeed[]
}): ProductionRepository & {
  getOrder(orderId: string): MemoryOrderRecord | undefined
} {
  const orderMap = new Map<string, MemoryOrderRecord>()

  for (const item of seed?.orders ?? []) {
    orderMap.set(item.id, {
      id: item.id,
      organizationId: item.organizationId,
      outletId: item.outletId,
      orderNumber: item.orderNumber,
      qrCodePayload: item.qrCodePayload,
      status: item.status,
      customerName: item.customerName,
      customerWhatsapp: item.customerWhatsapp,
      rackCode: item.rackCode ?? null,
      createdAt: item.createdAt ?? new Date().toISOString(),
      lines: item.lines.map((line) => ({
        id: line.id,
        serviceId: line.serviceId,
        serviceName: line.serviceName,
        workflowSteps: line.workflowSteps,
        items: line.items ?? [],
      })),
      stageLogs: (item.stageLogs ?? []).map((log) => ({
        stage: log.stage,
        completedBy: log.completedBy ?? null,
        completedByName: log.completedByName ?? null,
        completedAt: log.completedAt ?? new Date().toISOString(),
        rackCode: log.rackCode ?? null,
      })),
    })
  }

  function findOrder({
    organizationId,
    orderId,
  }: {
    organizationId: string
    orderId: string
  }): MemoryOrderRecord {
    const order = orderMap.get(orderId)
    if (!order || order.organizationId !== organizationId) {
      throw new RepositoryError('not_found', 'Order produksi tidak ditemukan')
    }
    return order
  }

  return {
    getOrder(orderId) {
      return orderMap.get(orderId)
    },

    async listQueue({ organizationId, params }): Promise<ProductionQueuePage> {
      const page = params.page
      const pageSize = params.pageSize
      const search = params.search?.trim().toLowerCase()

      const filtered = [...orderMap.values()]
        .filter((order) => order.organizationId === organizationId)
        .filter((order) => (params.outletId ? order.outletId === params.outletId : true))
        .filter((order) => isActiveProductionStatus(order.status))
        .filter((order) => {
          if (!search) return true
          return (
            order.orderNumber.toLowerCase().includes(search) ||
            order.customerName.toLowerCase().includes(search) ||
            order.qrCodePayload.toLowerCase().includes(search)
          )
        })
        .sort((left, right) => left.createdAt.localeCompare(right.createdAt))

      const start = (page - 1) * pageSize
      const items = filtered.slice(start, start + pageSize).map(toQueueItem)

      return { items, page, pageSize, total: filtered.length }
    },

    async lookupOrder({ organizationId, qrOrOrderNumber, outletId }) {
      const needle = qrOrOrderNumber.trim().toLowerCase()
      const order = [...orderMap.values()].find((entry) => {
        if (entry.organizationId !== organizationId) return false
        if (outletId && entry.outletId !== outletId) return false
        return (
          entry.orderNumber.toLowerCase() === needle || entry.qrCodePayload.toLowerCase() === needle
        )
      })
      return order ? toLookup(order) : null
    },

    async completeStage({ organizationId, payload, actor }) {
      const order = findOrder({ organizationId, orderId: payload.orderId })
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

      if (order.stageLogs.some((log) => log.stage === payload.stage)) {
        throw new RepositoryError('conflict', 'Tahapan produksi sudah dicentang')
      }

      const rackCode =
        payload.stage === 'rak_penyimpanan' ? (payload.rackCode?.trim() ?? null) : null
      if (payload.stage === 'rak_penyimpanan' && !rackCode) {
        throw new RepositoryError('conflict', 'Kode rak wajib diisi pada tahap rak penyimpanan')
      }

      const completedAt = new Date().toISOString()
      order.stageLogs.push({
        stage: payload.stage,
        completedBy: actor?.userId ?? null,
        completedByName: actor?.fullName ?? actor?.email ?? null,
        completedAt,
        rackCode,
      })

      if (rackCode) {
        order.rackCode = rackCode
      }

      const progress = splitStageProgress({
        requiredStages,
        completedStages: order.stageLogs.map((log) => log.stage),
      })
      order.status = nextProductionOrderStatus({
        currentStatus: order.status,
        remainingAfterCheck: progress.remainingStages,
      })

      return toLookup(order)
    },
  }
}

export type { ProductionCheckInputDTO }

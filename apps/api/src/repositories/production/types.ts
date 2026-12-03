import type {
  OrderItemDTO,
  OrderStatusDTO,
  PaginationParamsDTO,
  ProductionCheckInputDTO,
  ProductionQueueItemDTO,
  ProductionStageDTO,
} from '@babehwash-laundry-beta/shared/contracts'
import type { AuditActor } from '../../db/types'

export type ProductionQueueParams = PaginationParamsDTO & {
  outletId?: string | undefined
}

export type ProductionStageLogDTO = {
  stage: ProductionStageDTO
  completedBy: string | null
  completedByName: string | null
  completedAt: string
  rackCode: string | null
}

export type ProductionLookupLineDTO = {
  id: string
  serviceId: string
  serviceName: string
  workflowSteps: ProductionStageDTO[]
  items: OrderItemDTO[]
}

export type ProductionLookupResultDTO = {
  orderId: string
  orderNumber: string
  outletId: string
  customerName: string
  customerWhatsapp: string
  status: OrderStatusDTO
  qrCodePayload: string
  rackCode: string | null
  requiredStages: ProductionStageDTO[]
  completedStages: ProductionStageDTO[]
  remainingStages: ProductionStageDTO[]
  stageLogs: ProductionStageLogDTO[]
  lines: ProductionLookupLineDTO[]
  createdAt: string
}

export type ProductionQueuePage = {
  items: ProductionQueueItemDTO[]
  page: number
  pageSize: number
  total: number
}

export type ProductionRepository = {
  listQueue(input: {
    organizationId: string
    params: ProductionQueueParams
  }): Promise<ProductionQueuePage>

  lookupOrder(input: {
    organizationId: string
    qrOrOrderNumber: string
    outletId?: string | undefined
  }): Promise<ProductionLookupResultDTO | null>

  completeStage(input: {
    organizationId: string
    payload: ProductionCheckInputDTO
    actor?: AuditActor | undefined
  }): Promise<ProductionLookupResultDTO>
}

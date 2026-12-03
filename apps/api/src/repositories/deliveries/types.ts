import type {
  CompleteDeliveryInputDTO,
  DeliveryTaskDTO,
  DeliveryTaskListParamsDTO,
  DeliveryTaskStatusDTO,
  DeliveryTaskTypeDTO,
} from '@babehwash-laundry-beta/shared/contracts'
import type { AuditActor } from '../../db/types'

export type CreateDeliveryTaskInput = {
  outletId: string
  orderId: string
  taskType: DeliveryTaskTypeDTO
  courierUserId?: string | null | undefined
  address?: string | null | undefined
  codAmount?: number | null | undefined
  notes?: string | null | undefined
}

export type UpdateDeliveryTaskInput = {
  status?: DeliveryTaskStatusDTO | undefined
  courierUserId?: string | null | undefined
  address?: string | null | undefined
  codAmount?: number | null | undefined
  notes?: string | null | undefined
  proofPhotoObjectKey?: string | null | undefined
}

export type DeliveryTaskPage = {
  items: DeliveryTaskDTO[]
  page: number
  pageSize: number
  total: number
}

export type DeliveriesRepository = {
  listTasks(input: {
    organizationId: string
    params: DeliveryTaskListParamsDTO
  }): Promise<DeliveryTaskPage>

  getTask(input: { organizationId: string; taskId: string }): Promise<DeliveryTaskDTO | null>

  createTask(input: {
    organizationId: string
    payload: CreateDeliveryTaskInput
    actor?: AuditActor | undefined
  }): Promise<DeliveryTaskDTO>

  updateTask(input: {
    organizationId: string
    taskId: string
    payload: UpdateDeliveryTaskInput
    actor?: AuditActor | undefined
  }): Promise<DeliveryTaskDTO>

  completeTask(input: {
    organizationId: string
    taskId: string
    payload: CompleteDeliveryInputDTO
    actor?: AuditActor | undefined
  }): Promise<DeliveryTaskDTO>

  setProofPhoto(input: {
    organizationId: string
    taskId: string
    proofPhotoObjectKey: string
    actor?: AuditActor | undefined
  }): Promise<DeliveryTaskDTO>
}

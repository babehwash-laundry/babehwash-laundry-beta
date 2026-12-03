import type {
  CompleteDeliveryInputDTO,
  DeliveryTaskDTO,
  DeliveryTaskStatusDTO,
  DeliveryTaskTypeDTO,
  OrderStatusDTO,
  PaymentStatusDTO,
} from '@babehwash-laundry-beta/shared/contracts'
import { RepositoryError } from '../../http/errors'
import { assertDeliveryStatusTransition, derivePaymentStatus } from './helpers'
import type {
  CreateDeliveryTaskInput,
  DeliveriesRepository,
  DeliveryTaskPage,
  UpdateDeliveryTaskInput,
} from './types'

export type MemoryDeliveryOrderSeed = {
  id: string
  organizationId: string
  outletId: string
  orderNumber: string
  customerName: string
  customerWhatsapp: string
  status: OrderStatusDTO
  paymentStatus: PaymentStatusDTO
  total: number
  paidAmount: number
}

export type MemoryDeliveryTaskSeed = {
  id?: string
  organizationId: string
  outletId: string
  orderId: string
  courierUserId?: string | null
  taskType: DeliveryTaskTypeDTO
  status?: DeliveryTaskStatusDTO
  address?: string | null
  codAmount?: number | null
  proofPhotoObjectKey?: string | null
  notes?: string | null
  completedAt?: string | null
  createdAt?: string
  updatedAt?: string
}

type MemoryPaymentRecord = {
  id: string
  orderId: string
  paymentMethodId: string
  amount: number
  note: string | null
  createdBy: string | null
  paidAt: string
}

type MemoryTaskRecord = {
  id: string
  organizationId: string
  outletId: string
  orderId: string
  courierUserId: string | null
  taskType: DeliveryTaskTypeDTO
  status: DeliveryTaskStatusDTO
  address: string | null
  codAmount: number | null
  proofPhotoObjectKey: string | null
  notes: string | null
  completedAt: string | null
  createdAt: string
  updatedAt: string
}

function toTaskDTO({
  task,
  order,
}: {
  task: MemoryTaskRecord
  order: MemoryDeliveryOrderSeed
}): DeliveryTaskDTO {
  return {
    id: task.id,
    organizationId: task.organizationId,
    outletId: task.outletId,
    orderId: task.orderId,
    orderNumber: order.orderNumber,
    customerName: order.customerName,
    customerWhatsapp: order.customerWhatsapp,
    courierUserId: task.courierUserId,
    taskType: task.taskType,
    status: task.status,
    address: task.address,
    codAmount: task.codAmount,
    proofPhotoObjectKey: task.proofPhotoObjectKey,
    notes: task.notes,
    completedAt: task.completedAt,
    createdAt: task.createdAt,
    updatedAt: task.updatedAt,
  }
}

/** In-memory deliveries repository for route/unit tests without a live database. */
export function createMemoryDeliveriesRepository(seed?: {
  orders?: MemoryDeliveryOrderSeed[]
  tasks?: MemoryDeliveryTaskSeed[]
}): DeliveriesRepository & {
  getOrder(orderId: string): MemoryDeliveryOrderSeed | undefined
  listPayments(orderId: string): MemoryPaymentRecord[]
} {
  const orderMap = new Map<string, MemoryDeliveryOrderSeed>()
  const taskMap = new Map<string, MemoryTaskRecord>()
  const paymentList: MemoryPaymentRecord[] = []

  for (const order of seed?.orders ?? []) {
    orderMap.set(order.id, { ...order })
  }

  for (const task of seed?.tasks ?? []) {
    const id = task.id ?? crypto.randomUUID()
    const now = new Date().toISOString()
    taskMap.set(id, {
      id,
      organizationId: task.organizationId,
      outletId: task.outletId,
      orderId: task.orderId,
      courierUserId: task.courierUserId ?? null,
      taskType: task.taskType,
      status: task.status ?? 'assigned',
      address: task.address ?? null,
      codAmount: task.codAmount ?? null,
      proofPhotoObjectKey: task.proofPhotoObjectKey ?? null,
      notes: task.notes ?? null,
      completedAt: task.completedAt ?? null,
      createdAt: task.createdAt ?? now,
      updatedAt: task.updatedAt ?? now,
    })
  }

  function requireOrder(orderId: string): MemoryDeliveryOrderSeed {
    const order = orderMap.get(orderId)
    if (!order) {
      throw new RepositoryError('not_found', 'Order untuk tugas kurir tidak ditemukan')
    }
    return order
  }

  function requireTask({
    organizationId,
    taskId,
  }: {
    organizationId: string
    taskId: string
  }): MemoryTaskRecord {
    const task = taskMap.get(taskId)
    if (!task || task.organizationId !== organizationId) {
      throw new RepositoryError('not_found', 'Tugas kurir tidak ditemukan')
    }
    return task
  }

  function applyOrderStatusForTask({
    order,
    taskType,
    status,
  }: {
    order: MemoryDeliveryOrderSeed
    taskType: DeliveryTaskTypeDTO
    status: DeliveryTaskStatusDTO
  }) {
    if (taskType !== 'delivery') return
    if (status === 'in_progress' && order.status === 'ready') {
      order.status = 'out_for_delivery'
    }
    if (
      status === 'completed' &&
      (order.status === 'out_for_delivery' || order.status === 'ready')
    ) {
      order.status = 'completed'
    }
  }

  return {
    getOrder(orderId) {
      return orderMap.get(orderId)
    },

    listPayments(orderId) {
      return paymentList.filter((payment) => payment.orderId === orderId)
    },

    async listTasks({ organizationId, params }): Promise<DeliveryTaskPage> {
      const page = params.page
      const pageSize = params.pageSize
      const search = params.search?.trim().toLowerCase()

      const filtered = [...taskMap.values()]
        .filter((task) => task.organizationId === organizationId)
        .filter((task) => (params.outletId ? task.outletId === params.outletId : true))
        .filter((task) =>
          params.courierUserId ? task.courierUserId === params.courierUserId : true,
        )
        .filter((task) => (params.taskType ? task.taskType === params.taskType : true))
        .filter((task) => (params.status ? task.status === params.status : true))
        .filter((task) => {
          if (!search) return true
          const order = orderMap.get(task.orderId)
          if (!order) return false
          return (
            order.orderNumber.toLowerCase().includes(search) ||
            order.customerName.toLowerCase().includes(search) ||
            order.customerWhatsapp.toLowerCase().includes(search)
          )
        })
        .sort((left, right) => right.createdAt.localeCompare(left.createdAt))

      const start = (page - 1) * pageSize
      const items = filtered
        .slice(start, start + pageSize)
        .map((task) => toTaskDTO({ task, order: requireOrder(task.orderId) }))

      return { items, page, pageSize, total: filtered.length }
    },

    async getTask({ organizationId, taskId }) {
      const task = taskMap.get(taskId)
      if (!task || task.organizationId !== organizationId) return null
      return toTaskDTO({ task, order: requireOrder(task.orderId) })
    },

    async createTask({ organizationId, payload, actor: _actor }) {
      const order = requireOrder(payload.orderId)
      if (order.organizationId !== organizationId) {
        throw new RepositoryError('not_found', 'Order untuk tugas kurir tidak ditemukan')
      }
      if (order.outletId !== payload.outletId) {
        throw new RepositoryError('conflict', 'Outlet tugas harus sama dengan outlet order')
      }

      const now = new Date().toISOString()
      const id = crypto.randomUUID()
      const task: MemoryTaskRecord = {
        id,
        organizationId,
        outletId: payload.outletId,
        orderId: payload.orderId,
        courierUserId: payload.courierUserId ?? null,
        taskType: payload.taskType,
        status: 'assigned',
        address: payload.address ?? null,
        codAmount: payload.codAmount ?? null,
        proofPhotoObjectKey: null,
        notes: payload.notes ?? null,
        completedAt: null,
        createdAt: now,
        updatedAt: now,
      }
      taskMap.set(id, task)
      return toTaskDTO({ task, order })
    },

    async updateTask({ organizationId, taskId, payload }) {
      const task = requireTask({ organizationId, taskId })
      const order = requireOrder(task.orderId)

      if (payload.status) {
        assertDeliveryStatusTransition({ from: task.status, to: payload.status })
        task.status = payload.status
        applyOrderStatusForTask({ order, taskType: task.taskType, status: payload.status })
        if (payload.status === 'completed') {
          task.completedAt = new Date().toISOString()
        }
      }
      if (payload.courierUserId !== undefined) task.courierUserId = payload.courierUserId
      if (payload.address !== undefined) task.address = payload.address
      if (payload.codAmount !== undefined) task.codAmount = payload.codAmount
      if (payload.notes !== undefined) task.notes = payload.notes
      if (payload.proofPhotoObjectKey !== undefined) {
        task.proofPhotoObjectKey = payload.proofPhotoObjectKey
      }
      task.updatedAt = new Date().toISOString()

      return toTaskDTO({ task, order })
    },

    async completeTask({ organizationId, taskId, payload, actor }) {
      const task = requireTask({ organizationId, taskId })
      const order = requireOrder(task.orderId)
      assertDeliveryStatusTransition({ from: task.status, to: 'completed' })

      if (payload.proofPhotoObjectKey) {
        task.proofPhotoObjectKey = payload.proofPhotoObjectKey
      }
      if (payload.notes !== undefined) {
        task.notes = payload.notes
      }

      if (payload.codPayment) {
        const paidAt = new Date().toISOString()
        paymentList.push({
          id: crypto.randomUUID(),
          orderId: order.id,
          paymentMethodId: payload.codPayment.paymentMethodId,
          amount: payload.codPayment.amount,
          note: payload.codPayment.note ?? 'Pelunasan COD kurir',
          createdBy: actor?.userId ?? null,
          paidAt,
        })
        order.paidAmount += payload.codPayment.amount
        order.paymentStatus = derivePaymentStatus({
          paidAmount: order.paidAmount,
          total: order.total,
        })
      }

      task.status = 'completed'
      task.completedAt = new Date().toISOString()
      task.updatedAt = task.completedAt
      applyOrderStatusForTask({ order, taskType: task.taskType, status: 'completed' })

      return toTaskDTO({ task, order })
    },

    async setProofPhoto({ organizationId, taskId, proofPhotoObjectKey }) {
      const task = requireTask({ organizationId, taskId })
      const order = requireOrder(task.orderId)
      task.proofPhotoObjectKey = proofPhotoObjectKey
      task.updatedAt = new Date().toISOString()
      return toTaskDTO({ task, order })
    },
  }
}

export type { CompleteDeliveryInputDTO, CreateDeliveryTaskInput, UpdateDeliveryTaskInput }

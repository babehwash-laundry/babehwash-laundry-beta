import type { AuditEntityTypeDTO, DeliveryTaskDTO } from '@babehwash-laundry-beta/shared/contracts'
import { and, count, desc, eq, ilike, inArray, isNull, or } from 'drizzle-orm'
import type { Database } from '../../db/client'
import {
  actorUserIdOf,
  escapeLikePattern,
  totalOf,
  writeAuditLog,
} from '../../db/repository-helpers'
import { customers, deliveryTasks, orderPayments, orders, paymentMethods } from '../../db/schema'
import { RepositoryError } from '../../http/errors'
import { assertDeliveryStatusTransition, derivePaymentStatus } from './helpers'
import type { DeliveriesRepository, DeliveryTaskPage } from './types'

type DeliveryTaskRow = {
  id: string
  organizationId: string
  outletId: string
  orderId: string
  courierUserId: string | null
  taskType: DeliveryTaskDTO['taskType']
  status: DeliveryTaskDTO['status']
  address: string | null
  codAmount: number | null
  proofPhotoObjectKey: string | null
  notes: string | null
  completedAt: Date | null
  createdAt: Date
  updatedAt: Date
  order: {
    orderNumber: string
    status: string
    customer: { fullName: string; whatsappNumber: string } | null
  } | null
}

function toTaskDTO(row: DeliveryTaskRow): DeliveryTaskDTO {
  return {
    id: row.id,
    organizationId: row.organizationId,
    outletId: row.outletId,
    orderId: row.orderId,
    orderNumber: row.order?.orderNumber ?? '',
    customerName: row.order?.customer?.fullName ?? '',
    customerWhatsapp: row.order?.customer?.whatsappNumber ?? '',
    courierUserId: row.courierUserId,
    taskType: row.taskType,
    status: row.status,
    address: row.address,
    codAmount: row.codAmount,
    proofPhotoObjectKey: row.proofPhotoObjectKey,
    notes: row.notes,
    completedAt: row.completedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

async function loadTask({
  db,
  organizationId,
  taskId,
}: {
  db: Database
  organizationId: string
  taskId: string
}): Promise<DeliveryTaskRow | null> {
  const row = await db.query.deliveryTasks.findFirst({
    where: and(eq(deliveryTasks.id, taskId), eq(deliveryTasks.organizationId, organizationId)),
    with: {
      order: {
        columns: { orderNumber: true, status: true },
        with: {
          customer: {
            columns: { fullName: true, whatsappNumber: true },
          },
        },
      },
    },
  })
  return (row as DeliveryTaskRow | undefined) ?? null
}

async function applyOrderStatusForDelivery({
  executor,
  orderId,
  taskType,
  status,
  actorUserId,
}: {
  executor: Database
  orderId: string
  taskType: DeliveryTaskDTO['taskType']
  status: DeliveryTaskDTO['status']
  actorUserId: string | null
}) {
  if (taskType !== 'delivery') return

  const order = await executor.query.orders.findFirst({
    where: and(eq(orders.id, orderId), isNull(orders.deletedAt)),
    columns: { id: true, status: true },
  })
  if (!order) return

  let nextStatus = order.status
  if (status === 'in_progress' && order.status === 'ready') {
    nextStatus = 'out_for_delivery'
  }
  if (status === 'completed' && (order.status === 'out_for_delivery' || order.status === 'ready')) {
    nextStatus = 'completed'
  }

  if (nextStatus === order.status) return

  await executor
    .update(orders)
    .set({
      status: nextStatus,
      updatedBy: actorUserId,
      updatedAt: new Date(),
    })
    .where(eq(orders.id, order.id))
}

const auditEntity = 'delivery_task' as AuditEntityTypeDTO

function deliveryAuditSnapshot(task: DeliveryTaskDTO): Record<string, unknown> {
  return {
    id: task.id,
    outletId: task.outletId,
    orderId: task.orderId,
    courierUserId: task.courierUserId,
    taskType: task.taskType,
    status: task.status,
    address: task.address,
    codAmount: task.codAmount,
    proofPhotoObjectKey: task.proofPhotoObjectKey,
    notes: task.notes,
    completedAt: task.completedAt,
  }
}

async function findMatchingOrderIdsForSearch({
  db,
  organizationId,
  search,
}: {
  db: Database
  organizationId: string
  search: string
}): Promise<string[]> {
  const pattern = `%${escapeLikePattern(search)}%`
  const matchingCustomers = await db.query.customers.findMany({
    where: and(
      eq(customers.organizationId, organizationId),
      or(ilike(customers.fullName, pattern), ilike(customers.whatsappNumber, pattern)),
    ),
    columns: { id: true },
  })
  const customerIds = matchingCustomers.map((customer) => customer.id)
  const orderSearchFilters = [ilike(orders.orderNumber, pattern)]
  if (customerIds.length > 0) {
    orderSearchFilters.push(inArray(orders.customerId, customerIds))
  }

  const matchingOrders = await db.query.orders.findMany({
    where: and(eq(orders.organizationId, organizationId), or(...orderSearchFilters)),
    columns: { id: true },
  })
  return matchingOrders.map((order) => order.id)
}

/** Creates a Drizzle-backed deliveries repository under organization scope. */
export function createDrizzleDeliveriesRepository(db: Database): DeliveriesRepository {
  return {
    async listTasks({ organizationId, params }): Promise<DeliveryTaskPage> {
      const page = params.page
      const pageSize = params.pageSize
      const search = params.search?.trim()
      const offset = (page - 1) * pageSize

      const filters = [eq(deliveryTasks.organizationId, organizationId)]
      if (params.outletId) filters.push(eq(deliveryTasks.outletId, params.outletId))
      if (params.courierUserId) {
        filters.push(eq(deliveryTasks.courierUserId, params.courierUserId))
      }
      if (params.taskType) filters.push(eq(deliveryTasks.taskType, params.taskType))
      if (params.status) filters.push(eq(deliveryTasks.status, params.status))
      if (search) {
        const matchingOrderIds = await findMatchingOrderIdsForSearch({
          db,
          organizationId,
          search,
        })
        if (matchingOrderIds.length === 0) {
          return { items: [], page, pageSize, total: 0 }
        }
        filters.push(inArray(deliveryTasks.orderId, matchingOrderIds))
      }

      const whereClause = and(...filters)

      const [totalRowList, taskList] = await Promise.all([
        db.select({ total: count() }).from(deliveryTasks).where(whereClause),
        db.query.deliveryTasks.findMany({
          where: whereClause,
          orderBy: [desc(deliveryTasks.createdAt)],
          limit: pageSize,
          offset,
          with: {
            order: {
              columns: { orderNumber: true, status: true },
              with: {
                customer: {
                  columns: { fullName: true, whatsappNumber: true },
                },
              },
            },
          },
        }),
      ])

      return {
        items: (taskList as DeliveryTaskRow[]).map(toTaskDTO),
        page,
        pageSize,
        total: totalOf(totalRowList),
      }
    },

    async getTask({ organizationId, taskId }) {
      const row = await loadTask({ db, organizationId, taskId })
      return row ? toTaskDTO(row) : null
    },

    async createTask({ organizationId, payload, actor }) {
      return db.transaction(async (tx) => {
        const txDb = tx as unknown as Database
        const order = await txDb.query.orders.findFirst({
          where: and(
            eq(orders.id, payload.orderId),
            eq(orders.organizationId, organizationId),
            isNull(orders.deletedAt),
          ),
          columns: { id: true, outletId: true },
          with: {
            customer: {
              columns: { fullName: true, whatsappNumber: true },
            },
          },
        })
        if (!order) {
          throw new RepositoryError('not_found', 'Order untuk tugas kurir tidak ditemukan')
        }
        if (order.outletId !== payload.outletId) {
          throw new RepositoryError('conflict', 'Outlet tugas harus sama dengan outlet order')
        }

        const actorUserId = actorUserIdOf({ actor })
        const inserted = await tx
          .insert(deliveryTasks)
          .values({
            organizationId,
            outletId: payload.outletId,
            orderId: payload.orderId,
            courierUserId: payload.courierUserId ?? null,
            taskType: payload.taskType,
            status: 'assigned',
            address: payload.address ?? null,
            codAmount: payload.codAmount ?? null,
            notes: payload.notes ?? null,
            createdBy: actorUserId,
            updatedBy: actorUserId,
          })
          .returning({ id: deliveryTasks.id })

        const taskId = inserted[0]?.id
        if (!taskId) {
          throw new RepositoryError('conflict', 'Tugas kurir gagal disimpan')
        }

        const loaded = await loadTask({ db: txDb, organizationId, taskId })
        if (!loaded) {
          throw new RepositoryError('not_found', 'Tugas kurir tidak ditemukan')
        }

        const dto = toTaskDTO(loaded)
        await writeAuditLog({
          executor: tx,
          organizationId,
          actor,
          action: 'create',
          entityType: auditEntity,
          entityId: dto.id,
          afterData: deliveryAuditSnapshot(dto),
        })
        return dto
      })
    },

    async updateTask({ organizationId, taskId, payload, actor }) {
      return db.transaction(async (tx) => {
        const txDb = tx as unknown as Database
        const existing = await loadTask({
          db: txDb,
          organizationId,
          taskId,
        })
        if (!existing) {
          throw new RepositoryError('not_found', 'Tugas kurir tidak ditemukan')
        }

        if (payload.status) {
          assertDeliveryStatusTransition({ from: existing.status, to: payload.status })
        }

        const actorUserId = actorUserIdOf({ actor })
        const now = new Date()
        const nextStatus = payload.status ?? existing.status

        await tx
          .update(deliveryTasks)
          .set({
            status: nextStatus,
            courierUserId:
              payload.courierUserId !== undefined ? payload.courierUserId : existing.courierUserId,
            address: payload.address !== undefined ? payload.address : existing.address,
            codAmount: payload.codAmount !== undefined ? payload.codAmount : existing.codAmount,
            notes: payload.notes !== undefined ? payload.notes : existing.notes,
            proofPhotoObjectKey:
              payload.proofPhotoObjectKey !== undefined
                ? payload.proofPhotoObjectKey
                : existing.proofPhotoObjectKey,
            completedAt:
              nextStatus === 'completed' ? (existing.completedAt ?? now) : existing.completedAt,
            updatedBy: actorUserId,
            updatedAt: now,
          })
          .where(eq(deliveryTasks.id, taskId))

        await applyOrderStatusForDelivery({
          executor: txDb,
          orderId: existing.orderId,
          taskType: existing.taskType,
          status: nextStatus,
          actorUserId,
        })

        const loaded = await loadTask({
          db: txDb,
          organizationId,
          taskId,
        })
        if (!loaded) {
          throw new RepositoryError('not_found', 'Tugas kurir tidak ditemukan')
        }

        const dto = toTaskDTO(loaded)
        await writeAuditLog({
          executor: tx,
          organizationId,
          actor,
          action: 'update',
          entityType: auditEntity,
          entityId: dto.id,
          beforeData: deliveryAuditSnapshot(toTaskDTO(existing)),
          afterData: deliveryAuditSnapshot(dto),
        })
        return dto
      })
    },

    async completeTask({ organizationId, taskId, payload, actor }) {
      return db.transaction(async (tx) => {
        const txDb = tx as unknown as Database
        const existing = await loadTask({
          db: txDb,
          organizationId,
          taskId,
        })
        if (!existing) {
          throw new RepositoryError('not_found', 'Tugas kurir tidak ditemukan')
        }
        assertDeliveryStatusTransition({ from: existing.status, to: 'completed' })

        const actorUserId = actorUserIdOf({ actor })
        const now = new Date()

        if (payload.codPayment) {
          const order = await tx.query.orders.findFirst({
            where: and(eq(orders.id, existing.orderId), isNull(orders.deletedAt)),
            columns: {
              id: true,
              total: true,
              paidAmount: true,
              paymentStatus: true,
            },
          })
          if (!order) {
            throw new RepositoryError('not_found', 'Order untuk tugas kurir tidak ditemukan')
          }

          const method = await tx.query.paymentMethods.findFirst({
            where: and(
              eq(paymentMethods.id, payload.codPayment.paymentMethodId),
              eq(paymentMethods.organizationId, organizationId),
              isNull(paymentMethods.deletedAt),
            ),
            columns: { id: true },
          })
          if (!method) {
            throw new RepositoryError('not_found', 'Metode pembayaran COD tidak ditemukan')
          }

          await tx.insert(orderPayments).values({
            orderId: order.id,
            paymentMethodId: payload.codPayment.paymentMethodId,
            amount: payload.codPayment.amount,
            paidAt: now,
            note: payload.codPayment.note ?? 'Pelunasan COD kurir',
            createdBy: actorUserId,
          })

          const paidAmount = order.paidAmount + payload.codPayment.amount
          await tx
            .update(orders)
            .set({
              paidAmount,
              paymentStatus: derivePaymentStatus({ paidAmount, total: order.total }),
              updatedBy: actorUserId,
              updatedAt: now,
            })
            .where(eq(orders.id, order.id))
        }

        await tx
          .update(deliveryTasks)
          .set({
            status: 'completed',
            proofPhotoObjectKey: payload.proofPhotoObjectKey ?? existing.proofPhotoObjectKey,
            notes: payload.notes !== undefined ? payload.notes : existing.notes,
            completedAt: now,
            updatedBy: actorUserId,
            updatedAt: now,
          })
          .where(eq(deliveryTasks.id, taskId))

        await applyOrderStatusForDelivery({
          executor: txDb,
          orderId: existing.orderId,
          taskType: existing.taskType,
          status: 'completed',
          actorUserId,
        })

        const loaded = await loadTask({
          db: txDb,
          organizationId,
          taskId,
        })
        if (!loaded) {
          throw new RepositoryError('not_found', 'Tugas kurir tidak ditemukan')
        }

        const dto = toTaskDTO(loaded)
        await writeAuditLog({
          executor: tx,
          organizationId,
          actor,
          action: 'update',
          entityType: auditEntity,
          entityId: dto.id,
          beforeData: deliveryAuditSnapshot(toTaskDTO(existing)),
          afterData: deliveryAuditSnapshot(dto),
          metadata: payload.codPayment
            ? {
                codPayment: {
                  paymentMethodId: payload.codPayment.paymentMethodId,
                  amount: payload.codPayment.amount,
                },
              }
            : null,
        })
        return dto
      })
    },

    async setProofPhoto({ organizationId, taskId, proofPhotoObjectKey, actor }) {
      return db.transaction(async (tx) => {
        const txDb = tx as unknown as Database
        const existing = await loadTask({ db: txDb, organizationId, taskId })
        if (!existing) {
          throw new RepositoryError('not_found', 'Tugas kurir tidak ditemukan')
        }

        await tx
          .update(deliveryTasks)
          .set({
            proofPhotoObjectKey,
            updatedBy: actorUserIdOf({ actor }),
            updatedAt: new Date(),
          })
          .where(eq(deliveryTasks.id, taskId))

        const loaded = await loadTask({ db: txDb, organizationId, taskId })
        if (!loaded) {
          throw new RepositoryError('not_found', 'Tugas kurir tidak ditemukan')
        }

        const dto = toTaskDTO(loaded)
        await writeAuditLog({
          executor: tx,
          organizationId,
          actor,
          action: 'update',
          entityType: auditEntity,
          entityId: dto.id,
          beforeData: { proofPhotoObjectKey: existing.proofPhotoObjectKey },
          afterData: { proofPhotoObjectKey: dto.proofPhotoObjectKey },
        })
        return dto
      })
    },
  }
}

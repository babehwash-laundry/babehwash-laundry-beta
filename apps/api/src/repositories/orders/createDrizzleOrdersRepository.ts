import type {
  AuditEntityTypeDTO,
  CreateOrderInputDTO,
  OrderDetailDTO,
  OrderItemDTO,
  OrderLineDTO,
  OrderPaymentDTO,
  OrderStatusDTO,
  ProductionStageDTO,
  PublicReceiptDTO,
} from '@babehwash-laundry-beta/shared/contracts'
import { and, count, desc, eq, ilike, inArray, isNull, or, sql } from 'drizzle-orm'
import type { Database } from '../../db/client'
import {
  actorUserIdOf,
  escapeLikePattern,
  totalOf,
  writeAuditLog,
  type DbExecutor,
} from '../../db/repository-helpers'
import {
  customers,
  inventoryItems,
  inventoryMovements,
  orderItems,
  orderLines,
  orderPayments,
  orders,
  outlets,
  paymentMethods,
  perfumes,
  serviceInventoryUsages,
  services,
  vouchers,
} from '../../db/schema'
import { isConstraintError } from '../../http/errors'
import { DomainError } from '../customers/types'
import {
  buildItemSku,
  buildQrCodePayload,
  generateOrderNumber,
  generatePublicToken,
} from './identifiers'
import {
  aggregateInventoryUsage,
  assertInitialPayment,
  calculateOrderTotals,
  lineTotalOf,
  resolvePaymentStatus,
} from './pricing'
import type { OrdersRepository } from './types'

const auditEntity = 'order' as AuditEntityTypeDTO

function asStages(value: string[]): ProductionStageDTO[] {
  return value as ProductionStageDTO[]
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : value
}

async function loadOrderDetail(
  executor: DbExecutor,
  organizationId: string,
  orderId: string,
): Promise<OrderDetailDTO | null> {
  const row = await executor.query.orders.findFirst({
    where: and(
      eq(orders.id, orderId),
      eq(orders.organizationId, organizationId),
      isNull(orders.deletedAt),
    ),
    with: {
      customer: { columns: { fullName: true, whatsappNumber: true } },
      perfume: { columns: { name: true } },
      voucher: { columns: { code: true } },
      lines: {
        with: {
          items: true,
        },
      },
      payments: {
        with: {
          paymentMethod: { columns: { name: true } },
        },
      },
    },
  })
  if (!row) return null

  const lines: OrderLineDTO[] = (row.lines ?? []).map((line) => ({
    id: line.id,
    orderId: line.orderId,
    serviceId: line.serviceId,
    serviceName: line.serviceName,
    pricingUnit: line.pricingUnit,
    quantity: line.quantity,
    unitPrice: line.unitPrice,
    lineTotal: line.lineTotal,
    workflowSteps: asStages(line.workflowSteps),
    termsAndConditions: line.termsAndConditions ?? null,
    items: (line.items ?? []).map((item): OrderItemDTO => ({
      id: item.id,
      orderLineId: item.orderLineId,
      itemCatalogId: item.itemCatalogId,
      name: item.name,
      sku: item.sku,
      photoObjectKey: item.photoObjectKey,
      notes: item.notes,
    })),
  }))

  const payments: OrderPaymentDTO[] = (row.payments ?? []).map((payment) => ({
    id: payment.id,
    orderId: payment.orderId,
    paymentMethodId: payment.paymentMethodId,
    paymentMethodName: payment.paymentMethod?.name ?? '',
    amount: payment.amount,
    paidAt: toIso(payment.paidAt),
    note: payment.note,
    createdBy: payment.createdBy,
  }))

  return {
    id: row.id,
    organizationId: row.organizationId,
    outletId: row.outletId,
    customerId: row.customerId,
    customerName: row.customer?.fullName ?? '',
    customerWhatsapp: row.customer?.whatsappNumber ?? '',
    orderNumber: row.orderNumber,
    status: row.status,
    paymentStatus: row.paymentStatus,
    paymentTiming: row.paymentTiming,
    fulfillmentType: row.fulfillmentType,
    qrCodePayload: row.qrCodePayload,
    publicToken: row.publicToken,
    perfumeId: row.perfumeId,
    perfumeName: row.perfume?.name ?? null,
    voucherId: row.voucherId,
    voucherCode: row.voucher?.code ?? null,
    subtotal: row.subtotal,
    discount: row.discount,
    tax: row.tax,
    serviceFee: row.serviceFee,
    total: row.total,
    paidAmount: row.paidAmount,
    notes: row.notes,
    voidReason: row.voidReason,
    lines,
    payments,
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
  }
}

async function deductInventoryForOrder(input: {
  executor: DbExecutor
  organizationId: string
  outletId: string
  orderId: string
  lines: Array<{ serviceId: string; quantity: number }>
  actorUserId: string | null
}) {
  const serviceIdList = [...new Set(input.lines.map((line) => line.serviceId))]
  if (serviceIdList.length === 0) return

  const usageRowList = await input.executor.query.serviceInventoryUsages.findMany({
    where: inArray(serviceInventoryUsages.serviceId, serviceIdList),
  })

  const usageInputs = input.lines.flatMap((line) =>
    usageRowList
      .filter((usage) => usage.serviceId === line.serviceId)
      .map((usage) => ({
        inventoryItemId: usage.inventoryItemId,
        qtyPerUnit: usage.qtyPerUnit,
        quantity: line.quantity,
      })),
  )
  const aggregated = aggregateInventoryUsage(usageInputs)

  for (const [inventoryItemId, qty] of aggregated) {
    const item = await input.executor.query.inventoryItems.findFirst({
      where: and(
        eq(inventoryItems.id, inventoryItemId),
        eq(inventoryItems.organizationId, input.organizationId),
        eq(inventoryItems.outletId, input.outletId),
        isNull(inventoryItems.deletedAt),
      ),
    })
    if (!item) {
      throw new DomainError('validation_error', 'Resep inventori tidak valid untuk outlet ini')
    }
    if (item.stockQty < qty) {
      throw new DomainError('validation_error', 'Stok inventori tidak mencukupi')
    }

    try {
      await input.executor.insert(inventoryMovements).values({
        organizationId: input.organizationId,
        outletId: input.outletId,
        inventoryItemId,
        orderId: input.orderId,
        movementType: 'order_usage',
        quantity: -qty,
        note: 'Pemakaian otomatis saat submit order',
        createdBy: input.actorUserId,
      })
    } catch (error) {
      if (isConstraintError(error, '23505')) {
        continue
      }
      throw error
    }

    await input.executor
      .update(inventoryItems)
      .set({
        stockQty: sql`${inventoryItems.stockQty} - ${qty}`,
        updatedBy: input.actorUserId,
      })
      .where(eq(inventoryItems.id, inventoryItemId))
  }
}

async function reverseInventoryForOrder(input: {
  executor: DbExecutor
  organizationId: string
  outletId: string
  orderId: string
  actorUserId: string | null
}) {
  const usageMovements = await input.executor.query.inventoryMovements.findMany({
    where: and(
      eq(inventoryMovements.orderId, input.orderId),
      eq(inventoryMovements.movementType, 'order_usage'),
    ),
  })

  for (const usage of usageMovements) {
    const restoreQty = Math.abs(usage.quantity)
    try {
      await input.executor.insert(inventoryMovements).values({
        organizationId: input.organizationId,
        outletId: input.outletId,
        inventoryItemId: usage.inventoryItemId,
        orderId: input.orderId,
        movementType: 'void_reversal',
        quantity: restoreQty,
        note: 'Pembalikan stok setelah approve void',
        createdBy: input.actorUserId,
      })
    } catch (error) {
      if (isConstraintError(error, '23505')) {
        continue
      }
      throw error
    }

    await input.executor
      .update(inventoryItems)
      .set({
        stockQty: sql`${inventoryItems.stockQty} + ${restoreQty}`,
        updatedBy: input.actorUserId,
      })
      .where(eq(inventoryItems.id, usage.inventoryItemId))
  }
}

type PricedOrderLine = {
  serviceId: string
  serviceName: string
  pricingUnit: 'kg' | 'piece' | 'flat'
  quantity: number
  unitPrice: number
  lineTotal: number
  workflowSteps: string[]
  termsAndConditions: string | null
  items: CreateOrderInputDTO['lines'][number]['items']
}

async function loadOrderReferences(
  tx: DbExecutor,
  organizationId: string,
  input: CreateOrderInputDTO,
) {
  const outlet = await tx.query.outlets.findFirst({
    where: and(
      eq(outlets.id, input.outletId),
      eq(outlets.organizationId, organizationId),
      isNull(outlets.deletedAt),
    ),
  })
  if (!outlet) throw new DomainError('not_found', 'Outlet tidak ditemukan')

  const customer = await tx.query.customers.findFirst({
    where: and(
      eq(customers.id, input.customerId),
      eq(customers.organizationId, organizationId),
      isNull(customers.deletedAt),
    ),
  })
  if (!customer) throw new DomainError('not_found', 'Pelanggan tidak ditemukan')

  const perfume = input.perfumeId
    ? await tx.query.perfumes.findFirst({
        where: and(
          eq(perfumes.id, input.perfumeId),
          eq(perfumes.organizationId, organizationId),
          isNull(perfumes.deletedAt),
        ),
      })
    : null
  if (input.perfumeId && !perfume) {
    throw new DomainError('not_found', 'Parfum tidak ditemukan')
  }
  if (perfume && !perfume.isActive) {
    throw new DomainError('validation_error', 'Parfum tidak aktif')
  }

  const voucher = input.voucherId
    ? await tx.query.vouchers.findFirst({
        where: and(
          eq(vouchers.id, input.voucherId),
          eq(vouchers.organizationId, organizationId),
          isNull(vouchers.deletedAt),
        ),
      })
    : null
  if (input.voucherId && !voucher) {
    throw new DomainError('not_found', 'Voucher tidak ditemukan')
  }

  return { outlet, customer, perfume, voucher }
}

async function buildPricedOrderLines(
  tx: DbExecutor,
  organizationId: string,
  lineInputs: CreateOrderInputDTO['lines'],
): Promise<PricedOrderLine[]> {
  const pricedLines: PricedOrderLine[] = []

  for (const lineInput of lineInputs) {
    const service = await tx.query.services.findFirst({
      where: and(
        eq(services.id, lineInput.serviceId),
        eq(services.organizationId, organizationId),
        isNull(services.deletedAt),
      ),
    })
    if (!service || !service.isActive) {
      throw new DomainError('validation_error', 'Layanan tidak valid')
    }
    const unitPrice = service.unitPrice
    pricedLines.push({
      serviceId: service.id,
      serviceName: service.name,
      pricingUnit: service.pricingUnit,
      quantity: lineInput.quantity,
      unitPrice,
      lineTotal: lineTotalOf(lineInput.quantity, unitPrice),
      workflowSteps: service.workflowSteps,
      termsAndConditions: service.termsAndConditions ?? null,
      items: lineInput.items,
    })
  }

  return pricedLines
}

async function assertActivePaymentMethod(
  tx: DbExecutor,
  organizationId: string,
  paymentMethodId: string,
): Promise<void> {
  const method = await tx.query.paymentMethods.findFirst({
    where: and(
      eq(paymentMethods.id, paymentMethodId),
      eq(paymentMethods.organizationId, organizationId),
      isNull(paymentMethods.deletedAt),
    ),
  })
  if (!method || !method.isActive) {
    throw new DomainError('validation_error', 'Metode pembayaran tidak valid')
  }
}

async function insertOrderWithRetry(params: {
  tx: DbExecutor
  organizationId: string
  outlet: { id: string; code: string }
  customerId: string
  perfumeId: string | null
  voucherId: string | null
  totals: ReturnType<typeof calculateOrderTotals>
  input: CreateOrderInputDTO
  actorUserId: string | null
}): Promise<{ orderId: string; orderNumber: string }> {
  const { tx, organizationId, outlet, customerId, perfumeId, voucherId, totals, input } = params
  let orderNumber = generateOrderNumber({ outletCode: outlet.code })
  let publicToken = generatePublicToken()
  let insertedOrder: { id: string } | undefined

  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      const insertedList = await tx
        .insert(orders)
        .values({
          organizationId,
          outletId: outlet.id,
          customerId,
          orderNumber,
          status: 'received',
          paymentStatus: resolvePaymentStatus(input.initialPayment?.amount ?? 0, totals.total),
          paymentTiming: input.paymentTiming,
          fulfillmentType: input.fulfillmentType,
          qrCodePayload: buildQrCodePayload(orderNumber),
          publicToken,
          perfumeId,
          voucherId,
          subtotal: totals.subtotal,
          discount: totals.discount,
          tax: totals.tax,
          serviceFee: totals.serviceFee,
          total: totals.total,
          paidAmount: input.initialPayment?.amount ?? 0,
          notes: input.notes?.trim() || null,
          createdBy: params.actorUserId,
          updatedBy: params.actorUserId,
        })
        .returning({ id: orders.id })
      insertedOrder = insertedList[0]
      break
    } catch (error) {
      if (!isConstraintError(error, '23505')) throw error
      orderNumber = generateOrderNumber({ outletCode: outlet.code })
      publicToken = generatePublicToken()
    }
  }

  if (!insertedOrder) {
    throw new DomainError('conflict', 'Nomor order gagal digenerate')
  }

  return { orderId: insertedOrder.id, orderNumber }
}

async function insertOrderLinesAndItems(params: {
  tx: DbExecutor
  orderId: string
  orderNumber: string
  pricedLines: PricedOrderLine[]
}): Promise<void> {
  for (const [lineIndex, line] of params.pricedLines.entries()) {
    const lineInserted = await params.tx
      .insert(orderLines)
      .values({
        orderId: params.orderId,
        serviceId: line.serviceId,
        serviceName: line.serviceName,
        pricingUnit: line.pricingUnit,
        quantity: line.quantity,
        unitPrice: line.unitPrice,
        lineTotal: line.lineTotal,
        workflowSteps: line.workflowSteps,
        termsAndConditions: line.termsAndConditions,
      })
      .returning({ id: orderLines.id })
    const lineId = lineInserted[0]?.id
    if (!lineId) throw new DomainError('conflict', 'Baris order gagal disimpan')

    const itemInputList = line.items ?? []
    for (const [itemIndex, itemInput] of itemInputList.entries()) {
      await params.tx.insert(orderItems).values({
        orderLineId: lineId,
        itemCatalogId: itemInput.itemCatalogId ?? null,
        name: itemInput.name.trim(),
        sku:
          itemInput.sku?.trim() ||
          buildItemSku({ orderNumber: params.orderNumber, lineIndex, itemIndex }),
        notes: itemInput.notes?.trim() || null,
      })
    }
  }
}

export function createDrizzleOrdersRepository(db: Database): OrdersRepository {
  return {
    async createOrder(organizationId, input: CreateOrderInputDTO, actor) {
      const actorUserId = actorUserIdOf({ actor })

      return db.transaction(async (tx) => {
        const { outlet, customer, perfume, voucher } = await loadOrderReferences(
          tx,
          organizationId,
          input,
        )
        const pricedLines = await buildPricedOrderLines(tx, organizationId, input.lines)

        const totals = calculateOrderTotals({
          lines: pricedLines,
          perfumeExtraPrice: perfume?.extraPrice ?? 0,
          voucher: voucher
            ? {
                voucherType: voucher.voucherType,
                value: voucher.value,
                minOrderAmount: voucher.minOrderAmount,
                maxDiscountAmount: voucher.maxDiscountAmount,
                validFrom: voucher.validFrom,
                validTo: voucher.validTo,
                isActive: voucher.isActive,
              }
            : null,
          taxRateBps: outlet.taxRateBps,
          serviceFee: outlet.serviceFee,
        })

        assertInitialPayment({
          paymentTiming: input.paymentTiming,
          total: totals.total,
          initialAmount: input.initialPayment?.amount,
        })

        if (input.initialPayment) {
          await assertActivePaymentMethod(tx, organizationId, input.initialPayment.paymentMethodId)
        }

        const { orderId, orderNumber } = await insertOrderWithRetry({
          tx,
          organizationId,
          outlet,
          customerId: customer.id,
          perfumeId: perfume?.id ?? null,
          voucherId: voucher?.id ?? null,
          totals,
          input,
          actorUserId,
        })

        await insertOrderLinesAndItems({ tx, orderId, orderNumber, pricedLines })

        if (input.initialPayment) {
          await tx.insert(orderPayments).values({
            orderId,
            paymentMethodId: input.initialPayment.paymentMethodId,
            amount: input.initialPayment.amount,
            note: input.initialPayment.note?.trim() || null,
            createdBy: actorUserId,
          })
        }

        await deductInventoryForOrder({
          executor: tx,
          organizationId,
          outletId: outlet.id,
          orderId,
          lines: pricedLines,
          actorUserId,
        })

        const detail = await loadOrderDetail(tx, organizationId, orderId)
        if (!detail) throw new DomainError('conflict', 'Order gagal dimuat')

        await writeAuditLog({
          executor: tx,
          organizationId,
          actor,
          action: 'create',
          entityType: auditEntity,
          entityId: orderId,
          afterData: {
            id: detail.id,
            orderNumber: detail.orderNumber,
            total: detail.total,
            status: detail.status,
          },
        })

        return detail
      })
    },

    async listOrders(organizationId, params) {
      const page = params.page
      const pageSize = params.pageSize
      const offset = (page - 1) * pageSize
      const filters = [eq(orders.organizationId, organizationId), isNull(orders.deletedAt)]

      if (params.outletId) filters.push(eq(orders.outletId, params.outletId))
      if (params.status) filters.push(eq(orders.status, params.status))
      if (params.paymentStatus) filters.push(eq(orders.paymentStatus, params.paymentStatus))
      if (params.customerId) filters.push(eq(orders.customerId, params.customerId))

      const search = params.search?.trim()
      if (search) {
        const pattern = `%${escapeLikePattern(search)}%`
        filters.push(
          or(
            ilike(orders.orderNumber, pattern),
            ilike(customers.fullName, pattern),
            ilike(customers.whatsappNumber, pattern),
          )!,
        )
      }

      const whereClause = and(...filters)

      const [rowList, totalRowList] = await Promise.all([
        db
          .select({
            id: orders.id,
            outletId: orders.outletId,
            orderNumber: orders.orderNumber,
            status: orders.status,
            paymentStatus: orders.paymentStatus,
            customerName: customers.fullName,
            customerWhatsapp: customers.whatsappNumber,
            total: orders.total,
            paidAmount: orders.paidAmount,
            createdAt: orders.createdAt,
          })
          .from(orders)
          .leftJoin(customers, eq(orders.customerId, customers.id))
          .where(whereClause)
          .orderBy(desc(orders.createdAt), desc(orders.id))
          .limit(pageSize)
          .offset(offset),
        db
          .select({ total: count() })
          .from(orders)
          .leftJoin(customers, eq(orders.customerId, customers.id))
          .where(whereClause),
      ])

      return {
        items: rowList.map((row) => ({
          id: row.id,
          outletId: row.outletId,
          orderNumber: row.orderNumber,
          status: row.status,
          paymentStatus: row.paymentStatus,
          customerName: row.customerName ?? '',
          customerWhatsapp: row.customerWhatsapp ?? '',
          total: row.total,
          paidAmount: row.paidAmount,
          createdAt: toIso(row.createdAt),
        })),
        page,
        pageSize,
        total: totalOf(totalRowList),
      }
    },

    async getOrder(organizationId, orderId) {
      return loadOrderDetail(db, organizationId, orderId)
    },

    async getOrderSummary(organizationId, params) {
      const outletFilter = params?.outletId ? sql`and outlet_id = ${params.outletId}::uuid` : sql``

      const rowList = await db.execute(sql`
        select
          count(*) filter (
            where created_at >= (timezone('Asia/Jakarta', now()))::date
              and status <> 'voided'
              and deleted_at is null
          )::int as today_order_count,
          coalesce(sum(paid_amount) filter (
            where created_at >= (timezone('Asia/Jakarta', now()))::date
              and status <> 'voided'
              and deleted_at is null
          ), 0)::int as today_revenue,
          count(*) filter (where status = 'in_production' and deleted_at is null)::int as in_production_count,
          count(*) filter (where status = 'ready' and deleted_at is null)::int as ready_count,
          count(*) filter (where status = 'void_pending' and deleted_at is null)::int as void_pending_count
        from ${orders}
        where organization_id = ${organizationId}::uuid
          ${outletFilter}
      `)

      const row = rowList[0] as
        | {
            today_order_count?: number
            today_revenue?: number
            in_production_count?: number
            ready_count?: number
            void_pending_count?: number
          }
        | undefined

      return {
        todayOrderCount: Number(row?.today_order_count ?? 0),
        todayRevenue: Number(row?.today_revenue ?? 0),
        inProductionCount: Number(row?.in_production_count ?? 0),
        readyCount: Number(row?.ready_count ?? 0),
        voidPendingCount: Number(row?.void_pending_count ?? 0),
      }
    },

    async addPayment(organizationId, orderId, input, actor) {
      const actorUserId = actorUserIdOf({ actor })
      return db.transaction(async (tx) => {
        const order = await tx.query.orders.findFirst({
          where: and(
            eq(orders.id, orderId),
            eq(orders.organizationId, organizationId),
            isNull(orders.deletedAt),
          ),
        })
        if (!order) throw new DomainError('not_found', 'Order tidak ditemukan')
        if (order.status === 'voided' || order.status === 'void_pending') {
          throw new DomainError('conflict', 'Order void tidak dapat menerima pembayaran')
        }

        const method = await tx.query.paymentMethods.findFirst({
          where: and(
            eq(paymentMethods.id, input.paymentMethodId),
            eq(paymentMethods.organizationId, organizationId),
            isNull(paymentMethods.deletedAt),
          ),
        })
        if (!method || !method.isActive) {
          throw new DomainError('validation_error', 'Metode pembayaran tidak valid')
        }

        await tx.insert(orderPayments).values({
          orderId,
          paymentMethodId: input.paymentMethodId,
          amount: input.amount,
          note: input.note?.trim() || null,
          createdBy: actorUserId,
        })

        const paidAmount = order.paidAmount + input.amount
        await tx
          .update(orders)
          .set({
            paidAmount,
            paymentStatus: resolvePaymentStatus(paidAmount, order.total),
            updatedBy: actorUserId,
          })
          .where(eq(orders.id, orderId))

        const detail = await loadOrderDetail(tx, organizationId, orderId)
        if (!detail) throw new DomainError('not_found', 'Order tidak ditemukan')
        return detail
      })
    },

    async setItemPhoto(organizationId, orderId, itemId, photoObjectKey, actor) {
      return db.transaction(async (tx) => {
        const order = await tx.query.orders.findFirst({
          where: and(
            eq(orders.id, orderId),
            eq(orders.organizationId, organizationId),
            isNull(orders.deletedAt),
          ),
          columns: { id: true },
        })
        if (!order) throw new DomainError('not_found', 'Order tidak ditemukan')

        const item = await tx.query.orderItems.findFirst({
          where: eq(orderItems.id, itemId),
          with: {
            orderLine: {
              columns: { orderId: true },
            },
          },
        })
        if (!item || item.orderLine?.orderId !== orderId) {
          throw new DomainError('not_found', 'Item order tidak ditemukan')
        }

        const updatedList = await tx
          .update(orderItems)
          .set({ photoObjectKey })
          .where(eq(orderItems.id, itemId))
          .returning()
        const updated = updatedList[0]
        if (!updated) throw new DomainError('not_found', 'Item order tidak ditemukan')

        await tx
          .update(orders)
          .set({ updatedBy: actorUserIdOf({ actor }) })
          .where(eq(orders.id, orderId))

        return {
          id: updated.id,
          orderLineId: updated.orderLineId,
          itemCatalogId: updated.itemCatalogId,
          name: updated.name,
          sku: updated.sku,
          photoObjectKey: updated.photoObjectKey,
          notes: updated.notes,
        }
      })
    },

    async requestVoid(organizationId, orderId, input, actor) {
      const actorUserId = actorUserIdOf({ actor })
      return db.transaction(async (tx) => {
        const order = await tx.query.orders.findFirst({
          where: and(
            eq(orders.id, orderId),
            eq(orders.organizationId, organizationId),
            isNull(orders.deletedAt),
          ),
        })
        if (!order) throw new DomainError('not_found', 'Order tidak ditemukan')
        if (order.status === 'voided' || order.status === 'void_pending') {
          throw new DomainError('conflict', 'Order sudah dalam proses atau selesai di-void')
        }

        await tx
          .update(orders)
          .set({
            status: 'void_pending',
            voidReason: input.reason.trim(),
            updatedBy: actorUserId,
          })
          .where(eq(orders.id, orderId))

        await writeAuditLog({
          executor: tx,
          organizationId,
          actor,
          action: 'update',
          entityType: auditEntity,
          entityId: orderId,
          beforeData: { status: order.status },
          afterData: { status: 'void_pending', voidReason: input.reason.trim() },
        })

        const detail = await loadOrderDetail(tx, organizationId, orderId)
        if (!detail) throw new DomainError('not_found', 'Order tidak ditemukan')
        return detail
      })
    },

    async approveVoid(organizationId, orderId, actor) {
      const actorUserId = actorUserIdOf({ actor })
      return db.transaction(async (tx) => {
        const order = await tx.query.orders.findFirst({
          where: and(
            eq(orders.id, orderId),
            eq(orders.organizationId, organizationId),
            isNull(orders.deletedAt),
          ),
        })
        if (!order) throw new DomainError('not_found', 'Order tidak ditemukan')
        if (order.status !== 'void_pending') {
          throw new DomainError('conflict', 'Order tidak menunggu persetujuan void')
        }

        await reverseInventoryForOrder({
          executor: tx,
          organizationId,
          outletId: order.outletId,
          orderId,
          actorUserId,
        })

        const paymentStatus = order.paidAmount > 0 ? 'refunded' : order.paymentStatus
        await tx
          .update(orders)
          .set({
            status: 'voided',
            paymentStatus,
            updatedBy: actorUserId,
          })
          .where(eq(orders.id, orderId))

        await writeAuditLog({
          executor: tx,
          organizationId,
          actor,
          action: 'update',
          entityType: auditEntity,
          entityId: orderId,
          beforeData: { status: order.status },
          afterData: { status: 'voided', paymentStatus },
        })

        const detail = await loadOrderDetail(tx, organizationId, orderId)
        if (!detail) throw new DomainError('not_found', 'Order tidak ditemukan')
        return detail
      })
    },

    async rejectVoid(organizationId, orderId, actor) {
      const actorUserId = actorUserIdOf({ actor })
      return db.transaction(async (tx) => {
        const order = await tx.query.orders.findFirst({
          where: and(
            eq(orders.id, orderId),
            eq(orders.organizationId, organizationId),
            isNull(orders.deletedAt),
          ),
        })
        if (!order) throw new DomainError('not_found', 'Order tidak ditemukan')
        if (order.status !== 'void_pending') {
          throw new DomainError('conflict', 'Order tidak menunggu persetujuan void')
        }

        const restoredStatus: OrderStatusDTO = 'received'
        await tx
          .update(orders)
          .set({
            status: restoredStatus,
            voidReason: null,
            updatedBy: actorUserId,
          })
          .where(eq(orders.id, orderId))

        await writeAuditLog({
          executor: tx,
          organizationId,
          actor,
          action: 'update',
          entityType: auditEntity,
          entityId: orderId,
          beforeData: { status: order.status },
          afterData: { status: restoredStatus },
        })

        const detail = await loadOrderDetail(tx, organizationId, orderId)
        if (!detail) throw new DomainError('not_found', 'Order tidak ditemukan')
        return detail
      })
    },

    async getPublicReceipt(token): Promise<PublicReceiptDTO | null> {
      const row = await db.query.orders.findFirst({
        where: and(eq(orders.publicToken, token), isNull(orders.deletedAt)),
        with: {
          outlet: { columns: { name: true } },
          customer: { columns: { fullName: true } },
          lines: true,
        },
      })
      if (!row) return null

      return {
        orderNumber: row.orderNumber,
        outletName: row.outlet?.name ?? '',
        customerName: row.customer?.fullName ?? '',
        status: row.status,
        paymentStatus: row.paymentStatus,
        fulfillmentType: row.fulfillmentType,
        subtotal: row.subtotal,
        discount: row.discount,
        tax: row.tax,
        serviceFee: row.serviceFee,
        total: row.total,
        paidAmount: row.paidAmount,
        lines: (row.lines ?? []).map((line) => ({
          serviceName: line.serviceName,
          quantity: line.quantity,
          pricingUnit: line.pricingUnit,
          lineTotal: line.lineTotal,
          termsAndConditions: line.termsAndConditions ?? null,
        })),
        createdAt: toIso(row.createdAt),
      }
    },
  }
}

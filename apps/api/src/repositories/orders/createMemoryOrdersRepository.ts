import type {
  CreateOrderInputDTO,
  OrderDetailDTO,
  OrderItemDTO,
  OrderLineDTO,
  OrderPaymentDTO,
  OrderStatusDTO,
  ProductionStageDTO,
  PublicReceiptDTO,
} from '@babehwash-laundry-beta/shared/contracts'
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

export type MemoryOutletSeed = {
  id: string
  organizationId: string
  name: string
  code: string
  taxRateBps: number
  serviceFee: number
}

export type MemoryServiceSeed = {
  id: string
  organizationId: string
  name: string
  pricingUnit: 'kg' | 'piece' | 'flat'
  unitPrice: number
  workflowSteps: ProductionStageDTO[]
  termsAndConditions?: string | null
  isActive?: boolean
}

export type MemoryPerfumeSeed = {
  id: string
  organizationId: string
  name: string
  extraPrice: number
  isActive?: boolean
}

export type MemoryVoucherSeed = {
  id: string
  organizationId: string
  code: string
  voucherType: 'percent' | 'fixed'
  value: number
  minOrderAmount?: number | null
  maxDiscountAmount?: number | null
  validFrom?: string | null
  validTo?: string | null
  isActive?: boolean
}

export type MemoryPaymentMethodSeed = {
  id: string
  organizationId: string
  name: string
  isActive?: boolean
}

export type MemoryCustomerSeed = {
  id: string
  organizationId: string
  fullName: string
  whatsappNumber: string
}

export type MemoryInventoryItemSeed = {
  id: string
  organizationId: string
  outletId: string
  stockQty: number
}

export type MemoryServiceUsageSeed = {
  serviceId: string
  inventoryItemId: string
  qtyPerUnit: number
}

export type MemoryInventoryMovement = {
  id: string
  organizationId: string
  outletId: string
  inventoryItemId: string
  orderId: string
  movementType: 'order_usage' | 'void_reversal' | 'restock' | 'manual_adjust'
  quantity: number
}

type MemoryOrderRecord = OrderDetailDTO & {
  organizationId: string
  statusBeforeVoid?: OrderStatusDTO
}

export function createMemoryOrdersRepository(seed: {
  outlets: MemoryOutletSeed[]
  services: MemoryServiceSeed[]
  customers: MemoryCustomerSeed[]
  paymentMethods: MemoryPaymentMethodSeed[]
  perfumes?: MemoryPerfumeSeed[]
  vouchers?: MemoryVoucherSeed[]
  inventoryItems?: MemoryInventoryItemSeed[]
  serviceUsages?: MemoryServiceUsageSeed[]
}): OrdersRepository & {
  _orders: Map<string, MemoryOrderRecord>
  _movements: MemoryInventoryMovement[]
  _inventory: Map<string, MemoryInventoryItemSeed>
} {
  const orderMap = new Map<string, MemoryOrderRecord>()
  const movements: MemoryInventoryMovement[] = []
  const inventoryMap = new Map((seed.inventoryItems ?? []).map((item) => [item.id, { ...item }]))
  const outletMap = new Map(seed.outlets.map((item) => [item.id, item]))
  const serviceMap = new Map(seed.services.map((item) => [item.id, item]))
  const customerMap = new Map(seed.customers.map((item) => [item.id, item]))
  const paymentMap = new Map(seed.paymentMethods.map((item) => [item.id, item]))
  const perfumeMap = new Map((seed.perfumes ?? []).map((item) => [item.id, item]))
  const voucherMap = new Map((seed.vouchers ?? []).map((item) => [item.id, item]))
  const usages = seed.serviceUsages ?? []
  let orderSequence = 1

  function requireActiveOrder(organizationId: string, orderId: string) {
    const order = orderMap.get(orderId)
    if (!order || order.organizationId !== organizationId) {
      throw new DomainError('not_found', 'Order tidak ditemukan')
    }
    return order
  }

  function applyOrderUsage(order: MemoryOrderRecord, lines: OrderLineDTO[]) {
    const usageRows = lines.flatMap((line) =>
      usages
        .filter((usage) => usage.serviceId === line.serviceId)
        .map((usage) => ({
          inventoryItemId: usage.inventoryItemId,
          qtyPerUnit: usage.qtyPerUnit,
          quantity: line.quantity,
        })),
    )
    const aggregated = aggregateInventoryUsage(usageRows)
    for (const [inventoryItemId, qty] of aggregated) {
      const already = movements.some(
        (row) =>
          row.orderId === order.id &&
          row.inventoryItemId === inventoryItemId &&
          row.movementType === 'order_usage',
      )
      if (already) continue

      const item = inventoryMap.get(inventoryItemId)
      if (!item || item.outletId !== order.outletId) {
        throw new DomainError('validation_error', 'Resep inventori tidak valid untuk outlet ini')
      }
      if (item.stockQty < qty) {
        throw new DomainError('validation_error', 'Stok inventori tidak mencukupi')
      }
      item.stockQty -= qty
      movements.push({
        id: crypto.randomUUID(),
        organizationId: order.organizationId,
        outletId: order.outletId,
        inventoryItemId,
        orderId: order.id,
        movementType: 'order_usage',
        quantity: -qty,
      })
    }
  }

  function reverseOrderUsage(order: MemoryOrderRecord) {
    const usageMovements = movements.filter(
      (row) => row.orderId === order.id && row.movementType === 'order_usage',
    )
    for (const usage of usageMovements) {
      const already = movements.some(
        (row) =>
          row.orderId === order.id &&
          row.inventoryItemId === usage.inventoryItemId &&
          row.movementType === 'void_reversal',
      )
      if (already) continue
      const item = inventoryMap.get(usage.inventoryItemId)
      if (!item) continue
      const restoreQty = Math.abs(usage.quantity)
      item.stockQty += restoreQty
      movements.push({
        id: crypto.randomUUID(),
        organizationId: order.organizationId,
        outletId: order.outletId,
        inventoryItemId: usage.inventoryItemId,
        orderId: order.id,
        movementType: 'void_reversal',
        quantity: restoreQty,
      })
    }
  }

  function resolveOrderReferences(organizationId: string, input: CreateOrderInputDTO) {
    const outlet = outletMap.get(input.outletId)
    if (!outlet || outlet.organizationId !== organizationId) {
      throw new DomainError('not_found', 'Outlet tidak ditemukan')
    }
    const customer = customerMap.get(input.customerId)
    if (!customer || customer.organizationId !== organizationId) {
      throw new DomainError('not_found', 'Pelanggan tidak ditemukan')
    }

    const perfume = input.perfumeId ? perfumeMap.get(input.perfumeId) : null
    if (input.perfumeId && (!perfume || perfume.organizationId !== organizationId)) {
      throw new DomainError('not_found', 'Parfum tidak ditemukan')
    }
    if (perfume && perfume.isActive === false) {
      throw new DomainError('validation_error', 'Parfum tidak aktif')
    }

    const voucher = input.voucherId ? voucherMap.get(input.voucherId) : null
    if (input.voucherId && (!voucher || voucher.organizationId !== organizationId)) {
      throw new DomainError('not_found', 'Voucher tidak ditemukan')
    }

    return { outlet, customer, perfume, voucher }
  }

  function buildOrderLines(
    organizationId: string,
    lineInputs: CreateOrderInputDTO['lines'],
  ): OrderLineDTO[] {
    return lineInputs.map((lineInput) => {
      const service = serviceMap.get(lineInput.serviceId)
      if (!service || service.organizationId !== organizationId || service.isActive === false) {
        throw new DomainError('validation_error', 'Layanan tidak valid')
      }
      const unitPrice = service.unitPrice
      const lineId = crypto.randomUUID()
      const items: OrderItemDTO[] = (lineInput.items ?? []).map((itemInput) => ({
        id: crypto.randomUUID(),
        orderLineId: lineId,
        itemCatalogId: itemInput.itemCatalogId ?? null,
        name: itemInput.name.trim(),
        sku: itemInput.sku?.trim() || null,
        photoObjectKey: null,
        notes: itemInput.notes?.trim() || null,
      }))

      return {
        id: lineId,
        orderId: '',
        serviceId: service.id,
        serviceName: service.name,
        pricingUnit: service.pricingUnit,
        quantity: lineInput.quantity,
        unitPrice,
        lineTotal: lineTotalOf(lineInput.quantity, unitPrice),
        workflowSteps: service.workflowSteps,
        termsAndConditions: service.termsAndConditions ?? null,
        items,
      }
    })
  }

  function computeTotals(params: {
    lines: OrderLineDTO[]
    perfume: MemoryPerfumeSeed | null | undefined
    voucher: MemoryVoucherSeed | null | undefined
    outlet: MemoryOutletSeed
  }) {
    return calculateOrderTotals({
      lines: params.lines,
      perfumeExtraPrice: params.perfume?.extraPrice ?? 0,
      voucher: params.voucher
        ? {
            voucherType: params.voucher.voucherType,
            value: params.voucher.value,
            minOrderAmount: params.voucher.minOrderAmount ?? null,
            maxDiscountAmount: params.voucher.maxDiscountAmount ?? null,
            validFrom: params.voucher.validFrom ?? null,
            validTo: params.voucher.validTo ?? null,
            isActive: params.voucher.isActive ?? true,
          }
        : null,
      taxRateBps: params.outlet.taxRateBps,
      serviceFee: params.outlet.serviceFee,
    })
  }

  function resolveActivePaymentMethod(
    organizationId: string,
    paymentMethodId: string,
  ): MemoryPaymentMethodSeed {
    const method = paymentMap.get(paymentMethodId)
    if (!method || method.organizationId !== organizationId || method.isActive === false) {
      throw new DomainError('validation_error', 'Metode pembayaran tidak valid')
    }
    return method
  }

  function assignOrderIdentifiers(orderId: string, orderNumber: string, lines: OrderLineDTO[]) {
    for (const [lineIndex, line] of lines.entries()) {
      line.orderId = orderId
      for (const [itemIndex, item] of line.items.entries()) {
        if (!item.sku) {
          item.sku = buildItemSku({ orderNumber, lineIndex, itemIndex })
        }
      }
    }
  }

  function buildInitialPayments(params: {
    orderId: string
    paymentMethod: MemoryPaymentMethodSeed | null
    payment: CreateOrderInputDTO['initialPayment']
    paidAt: string
  }): OrderPaymentDTO[] {
    if (!params.payment || !params.paymentMethod) return []
    return [
      {
        id: crypto.randomUUID(),
        orderId: params.orderId,
        paymentMethodId: params.paymentMethod.id,
        paymentMethodName: params.paymentMethod.name,
        amount: params.payment.amount,
        paidAt: params.paidAt,
        note: params.payment.note?.trim() || null,
        createdBy: null,
      },
    ]
  }

  return {
    _orders: orderMap,
    _movements: movements,
    _inventory: inventoryMap,

    async createOrder(organizationId, input: CreateOrderInputDTO) {
      const { outlet, customer, perfume, voucher } = resolveOrderReferences(organizationId, input)
      const lines = buildOrderLines(organizationId, input.lines)
      const totals = computeTotals({ lines, perfume, voucher, outlet })

      const initialPayment = input.initialPayment
      assertInitialPayment({
        paymentTiming: input.paymentTiming,
        total: totals.total,
        initialAmount: initialPayment?.amount,
      })

      const paymentMethod = initialPayment
        ? resolveActivePaymentMethod(organizationId, initialPayment.paymentMethodId)
        : null

      const orderNumber = generateOrderNumber({
        outletCode: outlet.code,
        sequence: orderSequence++,
      })
      const orderId = crypto.randomUUID()
      const publicToken = generatePublicToken()
      const now = new Date().toISOString()
      const paidAmount = initialPayment?.amount ?? 0

      assignOrderIdentifiers(orderId, orderNumber, lines)
      const payments = buildInitialPayments({
        orderId,
        paymentMethod,
        payment: initialPayment,
        paidAt: now,
      })

      const detail: MemoryOrderRecord = {
        id: orderId,
        organizationId,
        outletId: outlet.id,
        customerId: customer.id,
        customerName: customer.fullName,
        customerWhatsapp: customer.whatsappNumber,
        orderNumber,
        status: 'received',
        paymentStatus: resolvePaymentStatus(paidAmount, totals.total),
        paymentTiming: input.paymentTiming,
        fulfillmentType: input.fulfillmentType,
        qrCodePayload: buildQrCodePayload(orderNumber),
        publicToken,
        perfumeId: perfume?.id ?? null,
        perfumeName: perfume?.name ?? null,
        voucherId: voucher?.id ?? null,
        voucherCode: voucher?.code ?? null,
        subtotal: totals.subtotal,
        discount: totals.discount,
        tax: totals.tax,
        serviceFee: totals.serviceFee,
        total: totals.total,
        paidAmount,
        notes: input.notes?.trim() || null,
        voidReason: null,
        lines,
        payments,
        createdAt: now,
        updatedAt: now,
      }

      applyOrderUsage(detail, lines)
      orderMap.set(orderId, detail)
      return structuredClone(detail)
    },

    async listOrders(organizationId, params) {
      let items = [...orderMap.values()].filter((row) => row.organizationId === organizationId)
      if (params.outletId) items = items.filter((row) => row.outletId === params.outletId)
      if (params.status) items = items.filter((row) => row.status === params.status)
      if (params.paymentStatus) {
        items = items.filter((row) => row.paymentStatus === params.paymentStatus)
      }
      if (params.customerId) items = items.filter((row) => row.customerId === params.customerId)
      if (params.search?.trim()) {
        const search = params.search.trim().toLowerCase()
        items = items.filter(
          (row) =>
            row.orderNumber.toLowerCase().includes(search) ||
            row.customerName.toLowerCase().includes(search) ||
            row.customerWhatsapp.toLowerCase().includes(search),
        )
      }
      items.sort(
        (left, right) =>
          right.createdAt.localeCompare(left.createdAt) || right.id.localeCompare(left.id),
      )
      const total = items.length
      const start = (params.page - 1) * params.pageSize
      return {
        items: items.slice(start, start + params.pageSize).map((row) => ({
          id: row.id,
          outletId: row.outletId,
          orderNumber: row.orderNumber,
          status: row.status,
          paymentStatus: row.paymentStatus,
          customerName: row.customerName,
          customerWhatsapp: row.customerWhatsapp,
          total: row.total,
          paidAmount: row.paidAmount,
          createdAt: row.createdAt,
        })),
        page: params.page,
        pageSize: params.pageSize,
        total,
      }
    },

    async getOrder(organizationId, orderId) {
      const order = orderMap.get(orderId)
      if (!order || order.organizationId !== organizationId) return null
      return structuredClone(order)
    },

    async getOrderSummary(organizationId, params) {
      const todayPrefix = new Date().toISOString().slice(0, 10)
      let items = [...orderMap.values()].filter((row) => row.organizationId === organizationId)
      if (params?.outletId) items = items.filter((row) => row.outletId === params.outletId)
      const todayItems = items.filter(
        (row) => row.createdAt.startsWith(todayPrefix) && row.status !== 'voided',
      )
      return {
        todayOrderCount: todayItems.length,
        todayRevenue: todayItems.reduce((sum, row) => sum + row.paidAmount, 0),
        inProductionCount: items.filter((row) => row.status === 'in_production').length,
        readyCount: items.filter((row) => row.status === 'ready').length,
        voidPendingCount: items.filter((row) => row.status === 'void_pending').length,
      }
    },

    async addPayment(organizationId, orderId, input) {
      const order = requireActiveOrder(organizationId, orderId)
      if (order.status === 'voided' || order.status === 'void_pending') {
        throw new DomainError('conflict', 'Order void tidak dapat menerima pembayaran')
      }
      const method = paymentMap.get(input.paymentMethodId)
      if (!method || method.organizationId !== organizationId || method.isActive === false) {
        throw new DomainError('validation_error', 'Metode pembayaran tidak valid')
      }
      const now = new Date().toISOString()
      order.payments.push({
        id: crypto.randomUUID(),
        orderId: order.id,
        paymentMethodId: method.id,
        paymentMethodName: method.name,
        amount: input.amount,
        paidAt: now,
        note: input.note?.trim() || null,
        createdBy: null,
      })
      order.paidAmount += input.amount
      order.paymentStatus = resolvePaymentStatus(order.paidAmount, order.total)
      order.updatedAt = now
      return structuredClone(order)
    },

    async setItemPhoto(organizationId, orderId, itemId, photoObjectKey) {
      const order = requireActiveOrder(organizationId, orderId)
      for (const line of order.lines) {
        const item = line.items.find((entry) => entry.id === itemId)
        if (item) {
          item.photoObjectKey = photoObjectKey
          order.updatedAt = new Date().toISOString()
          return structuredClone(item)
        }
      }
      throw new DomainError('not_found', 'Item order tidak ditemukan')
    },

    async requestVoid(organizationId, orderId, input) {
      const order = requireActiveOrder(organizationId, orderId)
      if (order.status === 'voided' || order.status === 'void_pending') {
        throw new DomainError('conflict', 'Order sudah dalam proses atau selesai di-void')
      }
      order.statusBeforeVoid = order.status
      order.status = 'void_pending'
      order.voidReason = input.reason.trim()
      order.updatedAt = new Date().toISOString()
      return structuredClone(order)
    },

    async approveVoid(organizationId, orderId) {
      const order = requireActiveOrder(organizationId, orderId)
      if (order.status !== 'void_pending') {
        throw new DomainError('conflict', 'Order tidak menunggu persetujuan void')
      }
      reverseOrderUsage(order)
      order.status = 'voided'
      order.paymentStatus = order.paidAmount > 0 ? 'refunded' : order.paymentStatus
      order.updatedAt = new Date().toISOString()
      return structuredClone(order)
    },

    async rejectVoid(organizationId, orderId) {
      const order = requireActiveOrder(organizationId, orderId)
      if (order.status !== 'void_pending') {
        throw new DomainError('conflict', 'Order tidak menunggu persetujuan void')
      }
      order.status = order.statusBeforeVoid ?? 'received'
      order.voidReason = null
      order.updatedAt = new Date().toISOString()
      return structuredClone(order)
    },

    async getPublicReceipt(token): Promise<PublicReceiptDTO | null> {
      const order = [...orderMap.values()].find((row) => row.publicToken === token)
      if (!order) return null
      const outlet = outletMap.get(order.outletId)
      return {
        orderNumber: order.orderNumber,
        outletName: outlet?.name ?? '',
        customerName: order.customerName,
        status: order.status,
        paymentStatus: order.paymentStatus,
        fulfillmentType: order.fulfillmentType,
        subtotal: order.subtotal,
        discount: order.discount,
        tax: order.tax,
        serviceFee: order.serviceFee,
        total: order.total,
        paidAmount: order.paidAmount,
        lines: order.lines.map((line) => ({
          serviceName: line.serviceName,
          quantity: line.quantity,
          pricingUnit: line.pricingUnit,
          lineTotal: line.lineTotal,
          termsAndConditions: line.termsAndConditions ?? null,
        })),
        createdAt: order.createdAt,
      }
    },
  }
}

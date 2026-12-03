import type { CustomerDTO, OrderSummaryDTO } from '@babehwash-laundry-beta/shared/contracts'
import { normalizeWhatsappNumber, toCustomerDto } from './toCustomerDto'
import { DomainError, type CustomersRepository, type UpdateCustomerInput } from './types'

export type MemoryCustomerSeed = {
  id?: string
  organizationId: string
  outletId?: string | null
  fullName: string
  whatsappNumber: string
  address?: string | null
  notes?: string | null
  createdAt?: string
  updatedAt?: string
  deletedAt?: string | null
}

export type MemoryCustomerOrderSeed = OrderSummaryDTO & {
  organizationId: string
  customerId: string
}

type CustomerRecord = CustomerDTO & { deletedAt: string | null }

export function createMemoryCustomersRepository(seed?: {
  customers?: MemoryCustomerSeed[]
  orders?: MemoryCustomerOrderSeed[]
}): CustomersRepository & {
  _customers: Map<string, CustomerRecord>
  _orders: MemoryCustomerOrderSeed[]
} {
  const customerMap = new Map<string, CustomerRecord>()
  const orderList: MemoryCustomerOrderSeed[] = [...(seed?.orders ?? [])]

  for (const item of seed?.customers ?? []) {
    const now = new Date().toISOString()
    const id = item.id ?? crypto.randomUUID()
    customerMap.set(id, {
      id,
      organizationId: item.organizationId,
      outletId: item.outletId ?? null,
      fullName: item.fullName,
      whatsappNumber: normalizeWhatsappNumber(item.whatsappNumber),
      address: item.address ?? null,
      notes: item.notes ?? null,
      createdAt: item.createdAt ?? now,
      updatedAt: item.updatedAt ?? now,
      deletedAt: item.deletedAt ?? null,
    })
  }

  function activeCustomer(organizationId: string, customerId: string) {
    const row = customerMap.get(customerId)
    if (!row || row.organizationId !== organizationId || row.deletedAt) return null
    return row
  }

  return {
    _customers: customerMap,
    _orders: orderList,

    async listCustomers(organizationId, params) {
      const search = params.search?.trim().toLowerCase()
      let items = [...customerMap.values()].filter(
        (row) => row.organizationId === organizationId && !row.deletedAt,
      )
      if (params.outletId) {
        items = items.filter((row) => row.outletId === params.outletId)
      }
      if (search) {
        items = items.filter(
          (row) =>
            row.fullName.toLowerCase().includes(search) ||
            row.whatsappNumber.toLowerCase().includes(search),
        )
      }
      items.sort(
        (left, right) =>
          right.createdAt.localeCompare(left.createdAt) || right.id.localeCompare(left.id),
      )
      const total = items.length
      const start = (params.page - 1) * params.pageSize
      const pageItems = items.slice(start, start + params.pageSize).map((row) => toCustomerDto(row))
      return { items: pageItems, page: params.page, pageSize: params.pageSize, total }
    },

    async getCustomer(organizationId, customerId) {
      const row = activeCustomer(organizationId, customerId)
      return row ? toCustomerDto(row) : null
    },

    async createCustomer(organizationId, input) {
      const whatsappNumber = normalizeWhatsappNumber(input.whatsappNumber)
      for (const row of customerMap.values()) {
        if (
          row.organizationId === organizationId &&
          !row.deletedAt &&
          row.whatsappNumber === whatsappNumber
        ) {
          throw new DomainError('conflict', 'Nomor WhatsApp sudah terdaftar')
        }
      }
      const now = new Date().toISOString()
      const id = crypto.randomUUID()
      const record: CustomerRecord = {
        id,
        organizationId,
        outletId: input.outletId ?? null,
        fullName: input.fullName.trim(),
        whatsappNumber,
        address: input.address?.trim() || null,
        notes: input.notes?.trim() || null,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      }
      customerMap.set(id, record)
      return toCustomerDto(record)
    },

    async updateCustomer(organizationId, customerId, input: UpdateCustomerInput) {
      const row = activeCustomer(organizationId, customerId)
      if (!row) return null

      if (input.whatsappNumber !== undefined) {
        const nextWhatsapp = normalizeWhatsappNumber(input.whatsappNumber)
        for (const other of customerMap.values()) {
          if (
            other.id !== customerId &&
            other.organizationId === organizationId &&
            !other.deletedAt &&
            other.whatsappNumber === nextWhatsapp
          ) {
            throw new DomainError('conflict', 'Nomor WhatsApp sudah terdaftar')
          }
        }
        row.whatsappNumber = nextWhatsapp
      }
      if (input.outletId !== undefined) row.outletId = input.outletId
      if (input.fullName !== undefined) row.fullName = input.fullName.trim()
      if (input.address !== undefined) row.address = input.address?.trim() || null
      if (input.notes !== undefined) row.notes = input.notes?.trim() || null
      row.updatedAt = new Date().toISOString()
      return toCustomerDto(row)
    },

    async deleteCustomer(organizationId, customerId) {
      const row = activeCustomer(organizationId, customerId)
      if (!row) return 'missing'
      row.deletedAt = new Date().toISOString()
      row.updatedAt = row.deletedAt
      return 'deleted'
    },

    async listCustomerOrders(organizationId, customerId, params) {
      if (!activeCustomer(organizationId, customerId)) {
        throw new DomainError('not_found', 'Pelanggan tidak ditemukan')
      }
      const items = orderList
        .filter((row) => row.organizationId === organizationId && row.customerId === customerId)
        .sort(
          (left, right) =>
            right.createdAt.localeCompare(left.createdAt) || right.id.localeCompare(left.id),
        )
      const total = items.length
      const start = (params.page - 1) * params.pageSize
      return {
        items: items.slice(start, start + params.pageSize),
        page: params.page,
        pageSize: params.pageSize,
        total,
      }
    },
  }
}

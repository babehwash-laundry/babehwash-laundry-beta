import type { CustomerDTO } from '@babehwash-laundry-beta/shared/contracts'

export function toCustomerDto(row: {
  id: string
  organizationId: string
  outletId: string | null
  fullName: string
  whatsappNumber: string
  address: string | null
  notes: string | null
  createdAt: Date | string
  updatedAt: Date | string
}): CustomerDTO {
  return {
    id: row.id,
    organizationId: row.organizationId,
    outletId: row.outletId,
    fullName: row.fullName,
    whatsappNumber: row.whatsappNumber,
    address: row.address,
    notes: row.notes,
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
    updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : row.updatedAt,
  }
}

export function normalizeWhatsappNumber(value: string): string {
  return value.trim().replace(/\s+/g, '')
}

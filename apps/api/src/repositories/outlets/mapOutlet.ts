import type { OutletDTO } from '@babehwash-laundry-beta/shared/contracts'
import type { OutletRowDTO } from '../../db/schema'

/** Maps an outlets row to the public OutletDTO wire shape. */
export function mapOutlet(row: OutletRowDTO): OutletDTO {
  return {
    id: row.id,
    organizationId: row.organizationId,
    name: row.name,
    code: row.code,
    address: row.address ?? null,
    phone: row.phone ?? null,
    whatsappNumber: row.whatsappNumber ?? null,
    socialLinks: row.socialLinks ?? null,
    termsAndConditions: row.termsAndConditions ?? null,
    taxRateBps: row.taxRateBps,
    serviceFee: row.serviceFee,
    logoObjectKey: row.logoObjectKey ?? null,
    isActive: row.isActive,
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt),
    updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : String(row.updatedAt),
  }
}

export function outletSnapshot(outlet: OutletDTO): Record<string, unknown> {
  return { ...outlet }
}

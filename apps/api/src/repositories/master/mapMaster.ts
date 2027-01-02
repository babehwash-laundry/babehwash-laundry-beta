import {
  PRODUCTION_STAGE_LIST,
  type ItemCatalogDTO,
  type PaymentMethodDTO,
  type PerfumeDTO,
  type ProductionStageDTO,
  type ServiceDTO,
  type VoucherDTO,
} from '@babehwash-laundry-beta/shared/contracts'
import type { ItemCatalogRowDTO, PerfumeRowDTO, ServiceRowDTO } from '../../db/schema'
import { paymentMethods, vouchers } from '../../db/schema'

type PaymentMethodRowDTO = typeof paymentMethods.$inferSelect
type VoucherRowDTO = typeof vouchers.$inferSelect

const productionStageSet = new Set<string>(PRODUCTION_STAGE_LIST)

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : String(value)
}

function toWorkflowSteps(raw: string[] | null | undefined): ProductionStageDTO[] {
  if (!raw || raw.length === 0) return []
  const stepList: ProductionStageDTO[] = []
  for (const entry of raw) {
    if (productionStageSet.has(entry)) {
      stepList.push(entry as ProductionStageDTO)
    }
  }
  return stepList
}

export function mapService(row: ServiceRowDTO): ServiceDTO {
  return {
    id: row.id,
    organizationId: row.organizationId,
    outletId: row.outletId ?? null,
    name: row.name,
    code: row.code,
    pricingUnit: row.pricingUnit,
    unitPrice: row.unitPrice,
    workflowSteps: toWorkflowSteps(row.workflowSteps),
    estimatedHours: row.estimatedHours ?? null,
    termsAndConditions: row.termsAndConditions ?? null,
    isActive: row.isActive,
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
  }
}

export function mapPerfume(row: PerfumeRowDTO): PerfumeDTO {
  return {
    id: row.id,
    organizationId: row.organizationId,
    name: row.name,
    code: row.code,
    extraPrice: row.extraPrice,
    isActive: row.isActive,
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
  }
}

export function mapItemCatalog(row: ItemCatalogRowDTO): ItemCatalogDTO {
  return {
    id: row.id,
    organizationId: row.organizationId,
    name: row.name,
    sku: row.sku,
    category: row.category ?? null,
    isActive: row.isActive,
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
  }
}

export function mapPaymentMethod(row: PaymentMethodRowDTO): PaymentMethodDTO {
  return {
    id: row.id,
    organizationId: row.organizationId,
    name: row.name,
    code: row.code,
    isActive: row.isActive,
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
  }
}

export function mapVoucher(row: VoucherRowDTO): VoucherDTO {
  return {
    id: row.id,
    organizationId: row.organizationId,
    code: row.code,
    name: row.name,
    voucherType: row.voucherType,
    value: row.value,
    minOrderAmount: row.minOrderAmount ?? null,
    maxDiscountAmount: row.maxDiscountAmount ?? null,
    validFrom: row.validFrom ? toIso(row.validFrom) : null,
    validTo: row.validTo ? toIso(row.validTo) : null,
    isActive: row.isActive,
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
  }
}

import type {
  InventoryMovementTypeDTO,
  PricingUnitDTO,
  ProductionStageDTO,
  VoucherTypeDTO,
} from '@babehwash-laundry-beta/shared/contracts'

export const PRICING_UNIT_LABEL: Record<PricingUnitDTO, string> = {
  kg: 'Per kg',
  piece: 'Per pcs',
  flat: 'Flat',
}

export const PRODUCTION_STAGE_LABEL: Record<ProductionStageDTO, string> = {
  input: 'Input',
  label: 'Label',
  sortir: 'Sortir',
  cleaning: 'Cleaning',
  spotting: 'Spotting',
  detailing: 'Detailing',
  cuci: 'Cuci',
  kering: 'Kering',
  setrika: 'Setrika',
  lipat: 'Lipat',
  pengemasan: 'Pengemasan',
  rak_penyimpanan: 'Rak penyimpanan',
}

export const VOUCHER_TYPE_LABEL: Record<VoucherTypeDTO, string> = {
  percent: 'Persen',
  fixed: 'Nominal tetap',
}

export const INVENTORY_MOVEMENT_LABEL: Record<InventoryMovementTypeDTO, string> = {
  order_usage: 'Pemakaian order',
  void_reversal: 'Pembalikan void',
  restock: 'Restock',
  manual_adjust: 'Penyesuaian manual',
}

export const PAYMENT_METHOD_CODE_HINT = 'Contoh: cash, transfer, qris'

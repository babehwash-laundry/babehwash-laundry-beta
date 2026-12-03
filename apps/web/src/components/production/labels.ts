import type { OrderStatusDTO, ProductionStageDTO } from '@babehwash-laundry-beta/shared/contracts'
import { getAppTimezone } from '@babehwash-laundry-beta/shared/locale'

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

export const ORDER_STATUS_LABEL: Record<OrderStatusDTO, string> = {
  draft: 'Draft',
  received: 'Diterima',
  in_production: 'Produksi',
  ready: 'Siap',
  out_for_delivery: 'Dalam pengantaran',
  completed: 'Selesai',
  void_pending: 'Menunggu void',
  voided: 'Void',
}

export function orderStatusBadgeVariant(
  status: OrderStatusDTO,
): 'income' | 'due' | 'muted' | 'capital' | 'expense' {
  switch (status) {
    case 'ready':
    case 'completed':
      return 'income'
    case 'in_production':
    case 'received':
      return 'capital'
    case 'out_for_delivery':
      return 'due'
    case 'void_pending':
    case 'voided':
      return 'expense'
    default:
      return 'muted'
  }
}

/** Formats an ISO timestamp for workshop checklist meta (e.g. 3 Des 2026, 14.32). */
export function formatProductionTimestamp(iso: string): string {
  const parsed = new Date(iso)
  if (Number.isNaN(parsed.getTime())) return iso

  const formatter = new Intl.DateTimeFormat('id-ID', {
    timeZone: getAppTimezone(),
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
  return formatter.format(parsed)
}

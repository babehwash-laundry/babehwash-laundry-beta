import type {
  AuditActionDTO,
  AuditEntityTypeDTO,
  AuditLogListParamsDTO,
  AuditLogPageResponseDTO,
} from '@babehwash-laundry-beta/shared/contracts'
import { getAuditLogList } from '@/services/audit-logs/get'
import { ApiClientRequestError } from '@/services/http'

function resolveActiveOrganizationId(organizationId: string): string {
  const trimmed = organizationId.trim()
  if (!trimmed) throw new Error('Organisasi aktif tidak tersedia')
  return trimmed
}

export class AuditLogsApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message)
    this.name = 'AuditLogsApiError'
  }
}

export const auditActionLabels: Record<AuditActionDTO, string> = {
  create: 'Buat',
  update: 'Ubah',
  delete: 'Hapus',
}

export const auditEntityTypeLabels: Record<AuditEntityTypeDTO, string> = {
  member: 'Pengguna',
  user_profile: 'Profil pengguna',
  organization: 'Organisasi',
  outlet: 'Outlet',
  service: 'Layanan',
  perfume: 'Parfum',
  item_catalog: 'Katalog item',
  payment_method: 'Metode bayar',
  voucher: 'Voucher',
  inventory_item: 'Bahan inventori',
  service_inventory_usage: 'Resep bahan',
  customer: 'Pelanggan',
  order: 'Order',
  production_stage: 'Tahap produksi',
  delivery_task: 'Tugas kurir',
  notification_log: 'Log notifikasi',
}

/** Returns the Indonesian display label for an audit action. */
export function auditActionLabel(action: AuditActionDTO): string {
  return auditActionLabels[action]
}

/** Returns the Indonesian display label for an audit entity type. */
export function auditEntityTypeLabel(entityType: AuditEntityTypeDTO): string {
  return auditEntityTypeLabels[entityType]
}

/** Fetches paginated organization audit logs via the audit-logs service. */
export async function fetchAuditLogs(
  organizationId: string,
  query: Partial<AuditLogListParamsDTO> = {},
): Promise<AuditLogPageResponseDTO> {
  const resolvedOrganizationId = resolveActiveOrganizationId(organizationId)
  try {
    return await getAuditLogList({
      organizationId: resolvedOrganizationId,
      ...query,
    })
  } catch (error) {
    if (error instanceof ApiClientRequestError) {
      throw new AuditLogsApiError(error.status, error.code, error.message)
    }
    throw error
  }
}

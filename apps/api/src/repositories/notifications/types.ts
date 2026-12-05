import type { NotificationStatusDTO } from '@babehwash-laundry-beta/shared/contracts'
import type { AuditActor } from '../../db/types'
import type { ReceiptLineSummary } from '../../services/fonnte'

export type NotificationLogDTO = {
  id: string
  organizationId: string
  orderId: string | null
  channel: string
  destination: string
  payload: Record<string, unknown> | null
  status: NotificationStatusDTO
  providerResponse: Record<string, unknown> | null
  createdBy: string | null
  createdAt: string
}

export type CreateNotificationLogInput = {
  organizationId: string
  orderId?: string | null
  channel?: string
  destination: string
  payload?: Record<string, unknown> | null
  status: NotificationStatusDTO
  providerResponse?: Record<string, unknown> | null
  createdBy?: string | null
  actor?: AuditActor | undefined
}

export type OrderReceiptContext = {
  orderId: string
  organizationId: string
  outletId: string
  outletName: string
  orderNumber: string
  customerName: string
  customerWhatsapp: string
  publicToken: string
  total: number
  paidAmount: number
  lines: ReceiptLineSummary[]
  deletedAt: string | null
}

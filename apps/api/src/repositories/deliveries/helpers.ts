import type {
  DeliveryTaskStatusDTO,
  PaymentStatusDTO,
} from '@babehwash-laundry-beta/shared/contracts'
import { RepositoryError } from '../../http/errors'

const DELIVERY_STATUS_FLOW: Record<DeliveryTaskStatusDTO, DeliveryTaskStatusDTO[]> = {
  assigned: ['in_progress', 'cancelled'],
  in_progress: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
}

/** Validates and returns the next delivery task status transition. */
export function assertDeliveryStatusTransition({
  from,
  to,
}: {
  from: DeliveryTaskStatusDTO
  to: DeliveryTaskStatusDTO
}): void {
  if (from === to) return
  const allowed = DELIVERY_STATUS_FLOW[from]
  if (!allowed.includes(to)) {
    throw new RepositoryError(
      'conflict',
      `Status tugas kurir tidak dapat berubah dari ${from} ke ${to}`,
    )
  }
}

/** Recalculates order payment status from paid and total amounts. */
export function derivePaymentStatus({
  paidAmount,
  total,
}: {
  paidAmount: number
  total: number
}): PaymentStatusDTO {
  if (paidAmount <= 0) return 'unpaid'
  if (paidAmount >= total) return 'paid'
  return 'partial'
}

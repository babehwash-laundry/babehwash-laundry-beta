import type { OrderStatusDTO, PaymentStatusDTO } from '@babehwash-laundry-beta/shared/contracts'
import { Badge } from '@/components/ui/badge'
import {
  ORDER_STATUS_LABEL,
  PAYMENT_STATUS_LABEL,
  orderStatusBadgeVariant,
  paymentStatusBadgeVariant,
} from '@/components/orders/labels'

export function OrderStatusBadge({ status }: { status: OrderStatusDTO }) {
  return <Badge variant={orderStatusBadgeVariant(status)}>{ORDER_STATUS_LABEL[status]}</Badge>
}

export function PaymentStatusBadge({ status }: { status: PaymentStatusDTO }) {
  return <Badge variant={paymentStatusBadgeVariant(status)}>{PAYMENT_STATUS_LABEL[status]}</Badge>
}

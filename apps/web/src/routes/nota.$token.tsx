import {
  FULFILLMENT_TYPE_LIST,
  ORDER_STATUS_LIST,
  PAYMENT_STATUS_LIST,
  type FulfillmentTypeDTO,
  type OrderStatusDTO,
  type PaymentStatusDTO,
  type PublicReceiptDTO,
} from '@babehwash-laundry-beta/shared/contracts'
import { createFileRoute } from '@tanstack/react-router'
import { useMemo } from 'react'
import {
  FULFILLMENT_LABEL,
  ORDER_STATUS_LABEL,
  PAYMENT_STATUS_LABEL,
  PRICING_UNIT_LABEL,
} from '@/components/orders/labels'
import { OrderStatusBadge, PaymentStatusBadge } from '@/components/orders/OrderStatusBadges'
import { InvoicePdfView } from '@/components/printing/InvoicePdfView'
import { AppLogoMark } from '@/components/layout/app-logo'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { EmptyState, ErrorState, ResponsiveListSkeleton } from '@/components/ui/states'
import { usePublicReceipt } from '@/hooks/api/useOrders'
import type { ReceiptPrintData } from '@/lib/printing/types'
import { ReceiptTextIcon } from 'lucide-react'

export const Route = createFileRoute('/nota/$token')({
  ssr: false,
  head: ({ params }) => ({
    meta: [{ title: `Nota ${params.token.slice(0, 8)} · Babehwash Laundry` }],
  }),
  component: PublicNotaPage,
})

function isOrderStatus(value: string): value is OrderStatusDTO {
  return (ORDER_STATUS_LIST as readonly string[]).includes(value)
}

function isPaymentStatus(value: string): value is PaymentStatusDTO {
  return (PAYMENT_STATUS_LIST as readonly string[]).includes(value)
}

function isFulfillment(value: string): value is FulfillmentTypeDTO {
  return (FULFILLMENT_TYPE_LIST as readonly string[]).includes(value)
}

function toReceiptPrintData(receipt: PublicReceiptDTO, token: string): ReceiptPrintData {
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  return {
    outletName: receipt.outletName,
    orderNumber: receipt.orderNumber,
    customerName: receipt.customerName,
    createdAt: receipt.createdAt,
    lines: receipt.lines.map((line) => ({
      serviceName: line.serviceName,
      quantity: line.quantity,
      pricingUnit: PRICING_UNIT_LABEL[line.pricingUnit],
      lineTotal: line.lineTotal,
    })),
    subtotal: receipt.subtotal,
    discount: receipt.discount,
    tax: receipt.tax,
    serviceFee: receipt.serviceFee,
    total: receipt.total,
    paidAmount: receipt.paidAmount,
    qrCodePayload: origin ? `${origin}/nota/${token}` : token,
    paymentStatusLabel: isPaymentStatus(receipt.paymentStatus)
      ? PAYMENT_STATUS_LABEL[receipt.paymentStatus]
      : receipt.paymentStatus,
    fulfillmentLabel: isFulfillment(receipt.fulfillmentType)
      ? FULFILLMENT_LABEL[receipt.fulfillmentType]
      : receipt.fulfillmentType,
    notes: isOrderStatus(receipt.status)
      ? `Status produksi: ${ORDER_STATUS_LABEL[receipt.status]}`
      : undefined,
  }
}

function PublicNotaPage() {
  const { token } = Route.useParams()
  const receiptQuery = usePublicReceipt({ token })

  const printData = useMemo(() => {
    if (!receiptQuery.data) return null
    return toReceiptPrintData(receiptQuery.data, token)
  }, [receiptQuery.data, token])

  let body
  if (receiptQuery.isPending) {
    body = <ResponsiveListSkeleton rows={6} columns={2} ariaLabel="Memuat nota digital" />
  } else if (receiptQuery.isError) {
    const rawMessage = receiptQuery.error.message.trim()
    const errorDescription =
      !rawMessage || rawMessage === 'Nota tidak ditemukan'
        ? 'Tautan nota tidak valid atau sudah kedaluwarsa.'
        : rawMessage
    body = (
      <ErrorState
        title="Nota tidak ditemukan"
        description={errorDescription}
        onRetry={() => void receiptQuery.refetch()}
      />
    )
  } else if (!receiptQuery.data || !printData) {
    body = (
      <EmptyState
        icon={ReceiptTextIcon}
        title="Nota tidak tersedia"
        description="Periksa tautan yang Anda buka."
      />
    )
  } else {
    const receipt = receiptQuery.data
    body = (
      <div className="space-y-4">
        <Card className="border-border/70 shadow-none">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
            <div className="flex items-center gap-3">
              <AppLogoMark size="lg" />
              <div>
                <p className="text-sm font-semibold">{receipt.outletName}</p>
                <p className="font-mono text-sm text-muted-foreground">{receipt.orderNumber}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {isOrderStatus(receipt.status) ? (
                <OrderStatusBadge status={receipt.status} />
              ) : (
                <Badge variant="muted">{receipt.status}</Badge>
              )}
              {isPaymentStatus(receipt.paymentStatus) ? (
                <PaymentStatusBadge status={receipt.paymentStatus} />
              ) : (
                <Badge variant="muted">{receipt.paymentStatus}</Badge>
              )}
            </div>
          </CardContent>
        </Card>

        <InvoicePdfView data={printData} />
      </div>
    )
  }

  return (
    <main className="min-h-svh bg-background px-4 py-6 text-foreground sm:px-6 sm:py-10">
      <div className="mx-auto w-full max-w-3xl">{body}</div>
    </main>
  )
}

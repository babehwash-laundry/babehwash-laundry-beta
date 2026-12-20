import { Link } from '@tanstack/react-router'
import {
  MessageSquareIcon,
  ReceiptTextIcon,
  Trash2Icon,
  UploadIcon,
  WalletIcon,
} from 'lucide-react'
import { useRef, useState } from 'react'
import { AddPaymentDialog } from '@/components/orders/AddPaymentDialog'
import {
  FULFILLMENT_LABEL,
  PRICING_UNIT_LABEL,
  canAddPayment,
  canEditOrderItems,
  canRequestVoid,
} from '@/components/orders/labels'
import { OrderPrintActions } from '@/components/orders/OrderPrintActions'
import { OrderStatusBadge, PaymentStatusBadge } from '@/components/orders/OrderStatusBadges'
import { RequestVoidDialog } from '@/components/orders/RequestVoidDialog'
import { QrCodeSvg } from '@/components/qr/QrCodeSvg'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Money } from '@/components/ui/money'
import { TruncatedText } from '@/components/ui/tooltip'
import { useSendOrderWhatsApp } from '@/hooks/api/useNotifications'
import { useUploadOrderItemPhoto } from '@/hooks/api/useOrders'
import { canSubmitPosOrder } from '@/lib/access'
import { formatCurrency, formatShortDate } from '@/lib/format'
import type { RoleDTO } from '@babehwash-laundry-beta/shared/auth'
import type { OrderDetailDTO } from '@/services/orders/get'

export type OrderDetailViewProps = {
  order: OrderDetailDTO
  organizationId: string | null
  role: RoleDTO | null
}

function formatTimestamp(value: string): string {
  const datePart = formatShortDate(value)
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return datePart
  const time = new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(parsed)
  return `${datePart}, ${time}`
}

/** Full order detail with payment, print, WA, photo, and void actions. */
export function OrderDetailView({ order, organizationId, role }: OrderDetailViewProps) {
  const canWritePos = canSubmitPosOrder(role)
  const remaining = Math.max(0, order.total - order.paidAmount)
  const [paymentOpen, setPaymentOpen] = useState(false)
  const [voidOpen, setVoidOpen] = useState(false)
  const sendWa = useSendOrderWhatsApp()
  const uploadPhoto = useUploadOrderItemPhoto()
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [uploadingItemId, setUploadingItemId] = useState<string | null>(null)

  const showPayment = canWritePos && canAddPayment(order.status, order.paymentStatus)
  const showVoidRequest = canWritePos && canRequestVoid(order.status)
  const showItemEdit = canWritePos && canEditOrderItems(order.status)
  const publicNotaPath = `/nota/${order.publicToken}`

  function pickPhoto(itemId: string) {
    setUploadingItemId(itemId)
    fileInputRef.current?.click()
  }

  async function uploadSelectedPhoto(fileList: FileList | null) {
    const file = fileList?.[0]
    const itemId = uploadingItemId
    setUploadingItemId(null)
    if (!file || !itemId) return
    try {
      await uploadPhoto.mutateAsync({
        params: { orderId: order.id, itemId, organizationId },
        body: { file },
      })
    } catch {
      // Toast handled by the mutation hook.
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-2">
          <p className="text-sm text-muted-foreground">
            <Link to="/orders" className="cursor-pointer underline-offset-4 hover:underline">
              Transaksi
            </Link>
            <span className="mx-1.5 text-border">/</span>
            <span className="font-mono">{order.orderNumber}</span>
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-2xl leading-tight font-extrabold tracking-[-0.03em] sm:text-3xl">
              {order.orderNumber}
            </h1>
            <OrderStatusBadge status={order.status} />
            <PaymentStatusBadge status={order.paymentStatus} />
          </div>
          <p className="text-sm text-muted-foreground">
            {order.customerName} · {order.customerWhatsapp} · {formatTimestamp(order.createdAt)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <OrderPrintActions order={order} organizationId={organizationId} />
          <Button
            type="button"
            variant="outline"
            loading={sendWa.isPending}
            disabled={!canWritePos}
            onClick={() =>
              void sendWa.mutateAsync({
                params: { orderId: order.id, organizationId },
              })
            }
          >
            <MessageSquareIcon className="size-4" aria-hidden="true" />
            Kirim WA
          </Button>
          {showPayment ? (
            <Button type="button" onClick={() => setPaymentOpen(true)}>
              <WalletIcon className="size-4" aria-hidden="true" />
              Pelunasan
            </Button>
          ) : null}
          {showVoidRequest ? (
            <Button type="button" variant="outline" onClick={() => setVoidOpen(true)}>
              <Trash2Icon className="size-4" aria-hidden="true" />
              Ajukan hapus
            </Button>
          ) : null}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Rincian layanan</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {order.lines.length === 0 ? (
                <p className="text-sm text-muted-foreground">Belum ada layanan.</p>
              ) : (
                order.lines.map((line) => (
                  <div key={line.id} className="rounded-xl border border-border/70 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-medium">{line.serviceName}</p>
                        <p className="text-sm text-muted-foreground">
                          {line.quantity} {PRICING_UNIT_LABEL[line.pricingUnit]} ×{' '}
                          {formatCurrency(line.unitPrice)}
                        </p>
                      </div>
                      <Money amount={line.lineTotal} className="text-sm font-semibold" />
                    </div>
                    {line.items.length > 0 ? (
                      <ul className="mt-3 space-y-2 border-t border-border/60 pt-3">
                        {line.items.map((item) => (
                          <li
                            key={item.id}
                            className="flex flex-wrap items-center justify-between gap-2 text-sm"
                          >
                            <div className="min-w-0">
                              <TruncatedText as="span" text={item.name} className="font-medium" />
                              {item.notes?.trim() ? (
                                <p className="text-muted-foreground">{item.notes}</p>
                              ) : null}
                              {item.photoObjectKey ? (
                                <p className="text-sm text-muted-foreground">Foto terunggah</p>
                              ) : null}
                            </div>
                            {showItemEdit ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                loading={uploadPhoto.isPending && uploadingItemId === item.id}
                                onClick={() => pickPhoto(item.id)}
                              >
                                <UploadIcon className="size-3.5" aria-hidden="true" />
                                Foto
                              </Button>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Pembayaran</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {order.payments.length === 0 ? (
                <p className="text-sm text-muted-foreground">Belum ada pembayaran.</p>
              ) : (
                order.payments.map((payment) => (
                  <div
                    key={payment.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-muted/40 px-3 py-2.5 text-sm"
                  >
                    <div>
                      <p className="font-medium">{payment.paymentMethodName}</p>
                      <p className="text-muted-foreground">{formatTimestamp(payment.paidAt)}</p>
                    </div>
                    <Money amount={payment.amount} tone="income" />
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Ringkasan</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Pemenuhan</span>
                <span>{FULFILLMENT_LABEL[order.fulfillmentType]}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Subtotal</span>
                <Money amount={order.subtotal} />
              </div>
              {order.discount > 0 ? (
                <div className="flex justify-between gap-3">
                  <span className="text-muted-foreground">Diskon</span>
                  <Money amount={-order.discount} tone="expense" />
                </div>
              ) : null}
              {order.tax > 0 ? (
                <div className="flex justify-between gap-3">
                  <span className="text-muted-foreground">Pajak</span>
                  <Money amount={order.tax} />
                </div>
              ) : null}
              {order.serviceFee > 0 ? (
                <div className="flex justify-between gap-3">
                  <span className="text-muted-foreground">Biaya layanan</span>
                  <Money amount={order.serviceFee} />
                </div>
              ) : null}
              <div className="flex justify-between gap-3 border-t border-border pt-2 text-base font-semibold">
                <span>Total</span>
                <Money amount={order.total} />
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Dibayar</span>
                <Money amount={order.paidAmount} tone="income" />
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Sisa</span>
                <Money amount={remaining} tone={remaining > 0 ? 'expense' : 'neutral'} />
              </div>
              {order.notes?.trim() ? (
                <div className="border-t border-border pt-3">
                  <p className="text-sm tracking-[0.06em] text-muted-foreground uppercase">
                    Catatan
                  </p>
                  <p className="mt-1 text-muted-foreground">{order.notes}</p>
                </div>
              ) : null}
              {order.voidReason?.trim() ? (
                <div className="rounded-xl bg-destructive-soft px-3 py-2 text-destructive">
                  Alasan hapus: {order.voidReason}
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ReceiptTextIcon className="size-4" aria-hidden="true" />
                Nota digital
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col items-start gap-3">
              <QrCodeSvg payload={order.qrCodePayload} size={120} />
              <Button
                variant="outline"
                size="sm"
                render={<a href={publicNotaPath} target="_blank" rel="noreferrer" />}
              >
                Buka /nota/{order.publicToken.slice(0, 8)}…
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(event) => void uploadSelectedPhoto(event.target.files)}
      />

      <AddPaymentDialog
        key={paymentOpen ? `pay-${order.id}-${remaining}` : 'pay-closed'}
        open={paymentOpen}
        orderId={order.id}
        orderNumber={order.orderNumber}
        remaining={remaining}
        organizationId={organizationId}
        onOpenChange={setPaymentOpen}
      />
      <RequestVoidDialog
        key={voidOpen ? `void-${order.id}` : 'void-closed'}
        open={voidOpen}
        orderId={order.id}
        orderNumber={order.orderNumber}
        organizationId={organizationId}
        onOpenChange={setVoidOpen}
      />
    </div>
  )
}

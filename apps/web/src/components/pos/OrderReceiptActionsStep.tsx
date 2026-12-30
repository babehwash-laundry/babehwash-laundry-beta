import type { CreateOrderInputDTO } from '@babehwash-laundry-beta/shared/contracts'
import { MessageCircleIcon, RefreshCwIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { InvoicePdfView } from '@/components/printing/InvoicePdfView'
import { ProductionLabelPrint } from '@/components/printing/ProductionLabelPrint'
import { ThermalReceiptPrint } from '@/components/printing/ThermalReceiptPrint'
import { fulfillmentLabel, paymentTimingLabel } from '@/components/pos/calc'
import type { PosDraft, PosSubmittedOrder, PosTotals } from '@/components/pos/types'
import { Button } from '@/components/ui/button'
import { FormErrorAlert } from '@/components/ui/field'
import { Money } from '@/components/ui/money'
import { QrCodeSvg } from '@/components/qr/QrCodeSvg'
import { useCreateOrder, useUploadOrderItemPhoto } from '@/hooks/api/useOrders'
import { useSendOrderWhatsApp } from '@/hooks/api/useNotifications'
import type { ReceiptPrintData, ProductionLabelData } from '@/lib/printing/types'
import { cn } from '@/lib/utils'

export type OrderReceiptActionsStepProps = {
  draft: PosDraft
  totals: PosTotals
  outletName: string
  outletAddress: string | null
  outletPhone: string | null
  submitted: PosSubmittedOrder | null
  onSubmitted: (value: PosSubmittedOrder) => void
  onBack: () => void
  onNewOrder: () => void
  className?: string
}

function buildCreateBody(draft: PosDraft, totals: PosTotals): CreateOrderInputDTO {
  if (!draft.outletId) throw new Error('Outlet belum dipilih.')
  if (!draft.customer) throw new Error('Pelanggan belum dipilih.')
  if (draft.lines.length === 0) throw new Error('Keranjang masih kosong.')
  if (draft.voucherId && totals.voucherMessage) {
    throw new Error(
      `Voucher belum dapat diterapkan: ${totals.voucherMessage} Kembali ke langkah Layanan untuk menambah belanja atau melepas voucher.`,
    )
  }

  const garmentItems = draft.items
    .filter((item) => item.name.trim())
    .map((item) => ({
      itemCatalogId: item.itemCatalogId,
      name: item.name.trim(),
      sku: item.sku ?? undefined,
      notes: item.notes.trim() || undefined,
    }))

  const lines = draft.lines.map((line, index) => ({
    serviceId: line.serviceId,
    quantity: line.quantity,
    unitPrice: line.unitPrice,
    items: index === 0 && garmentItems.length > 0 ? garmentItems : undefined,
  }))

  const body: CreateOrderInputDTO = {
    outletId: draft.outletId,
    customerId: draft.customer.id,
    perfumeId: draft.perfumeId,
    voucherId: draft.voucherId,
    fulfillmentType: draft.fulfillmentType,
    paymentTiming: draft.paymentTiming,
    lines,
    notes: draft.notes.trim() || undefined,
  }

  if (totals.payableNow > 0 && draft.paymentMethodId) {
    body.initialPayment = {
      paymentMethodId: draft.paymentMethodId,
      amount: totals.payableNow,
    }
  }

  return body
}

function paymentStatusLabel(status: PosSubmittedOrder['order']['paymentStatus']): string {
  switch (status) {
    case 'paid':
      return 'Lunas'
    case 'partial':
      return 'Sebagian'
    case 'unpaid':
      return 'Belum lunas'
    default:
      return status
  }
}

function toReceiptData(submitted: PosSubmittedOrder): ReceiptPrintData {
  const { order } = submitted
  return {
    outletName: submitted.outletName,
    outletAddress: submitted.outletAddress,
    outletPhone: submitted.outletPhone,
    orderNumber: order.orderNumber,
    customerName: order.customerName,
    customerWhatsapp: order.customerWhatsapp,
    createdAt: order.createdAt,
    lines: order.lines.map((line) => ({
      serviceName: line.serviceName,
      quantity: line.quantity,
      pricingUnit: line.pricingUnit,
      unitPrice: line.unitPrice,
      lineTotal: line.lineTotal,
    })),
    subtotal: order.subtotal,
    discount: order.discount,
    tax: order.tax,
    serviceFee: order.serviceFee,
    total: order.total,
    paidAmount: order.paidAmount,
    qrCodePayload: order.qrCodePayload,
    notes: order.notes,
    paymentStatusLabel: paymentStatusLabel(order.paymentStatus),
    fulfillmentLabel: fulfillmentLabel(order.fulfillmentType),
  }
}

function SubmittedOrderSummary({ submitted }: { submitted: PosSubmittedOrder }) {
  return (
    <div className="rounded-2xl border border-emerald-500/30 bg-emerald-50/70 px-4 py-4 dark:bg-emerald-950/30">
      <p className="text-sm text-muted-foreground">Nota tersimpan</p>
      <p className="mt-1 font-display text-xl font-bold tracking-tight tabular-nums">
        {submitted.order.orderNumber}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-4">
        <QrCodeSvg payload={submitted.order.qrCodePayload} size={96} />
        <div className="space-y-1 text-sm">
          <p className="font-medium">{submitted.order.customerName}</p>
          <p className="text-muted-foreground tabular-nums">{submitted.order.customerWhatsapp}</p>
          <Money amount={submitted.order.total} className="text-base font-semibold" />
        </div>
      </div>
    </div>
  )
}

function OrderPreviewCard({ draft, totals }: { draft: PosDraft; totals: PosTotals }) {
  return (
    <div className="rounded-2xl border border-border bg-card px-4 py-4">
      <p className="text-sm text-muted-foreground">Preview nota</p>
      <p className="mt-1 font-display text-lg font-bold tracking-tight">
        {draft.customer?.fullName ?? '—'}
      </p>
      <p className="text-sm text-muted-foreground tabular-nums">
        {draft.customer?.whatsappNumber ?? '—'}
      </p>

      <ul className="mt-4 space-y-2 border-t border-border/70 pt-3 text-sm">
        {draft.lines.map((line) => (
          <li key={line.localId} className="flex items-start justify-between gap-3">
            <span>
              {line.serviceName}
              <span className="mt-0.5 block text-muted-foreground tabular-nums">
                {line.quantity} {line.pricingUnit}
              </span>
            </span>
            <Money amount={Math.round(line.quantity * line.unitPrice)} className="font-medium" />
          </li>
        ))}
      </ul>

      <div className="mt-3 space-y-1.5 border-t border-border/70 pt-3 text-sm">
        <div className="flex justify-between gap-3">
          <span className="text-muted-foreground">Waktu bayar</span>
          <span className="font-medium">{paymentTimingLabel(draft.paymentTiming)}</span>
        </div>
        <div className="flex justify-between gap-3">
          <span className="text-muted-foreground">Item pakaian</span>
          <span className="font-medium tabular-nums">{draft.items.length}</span>
        </div>
        <div className="flex justify-between gap-3">
          <span className="text-muted-foreground">Subtotal</span>
          <Money amount={totals.subtotal} />
        </div>
        {totals.discount > 0 || draft.voucherId ? (
          <div className="flex justify-between gap-3">
            <span className="text-muted-foreground">Diskon</span>
            <Money
              amount={totals.discount > 0 ? -totals.discount : 0}
              className={cn(totals.discount > 0 && 'text-emerald-700 dark:text-emerald-300')}
            />
          </div>
        ) : null}
        {draft.voucherId && totals.voucherMessage ? (
          <p className="rounded-xl border border-amber-500/30 bg-amber-50/80 px-3 py-2 text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">
            Voucher belum dapat diterapkan: {totals.voucherMessage} Kembali ke langkah Layanan untuk
            menambah belanja atau melepas voucher.
          </p>
        ) : null}
        {totals.tax > 0 ? (
          <div className="flex justify-between gap-3">
            <span className="text-muted-foreground">Pajak</span>
            <Money amount={totals.tax} />
          </div>
        ) : null}
        {totals.serviceFee > 0 ? (
          <div className="flex justify-between gap-3">
            <span className="text-muted-foreground">Biaya layanan</span>
            <Money amount={totals.serviceFee} />
          </div>
        ) : null}
        <div className="flex justify-between gap-3 pt-1">
          <span className="font-medium">Total</span>
          <Money amount={totals.total} className="text-base font-semibold" />
        </div>
        <div className="flex justify-between gap-3">
          <span className="font-medium">Bayar sekarang</span>
          <Money amount={totals.payableNow} className="font-semibold" />
        </div>
      </div>
    </div>
  )
}

/** Step 4: preview/submit order, then print/WA/PDF/label actions. */
export function OrderReceiptActionsStep({
  draft,
  totals,
  outletName,
  outletAddress,
  outletPhone,
  submitted,
  onSubmitted,
  onBack,
  onNewOrder,
  className,
}: OrderReceiptActionsStepProps) {
  const createOrder = useCreateOrder()
  const uploadPhoto = useUploadOrderItemPhoto()
  const sendWhatsApp = useSendOrderWhatsApp()
  const [error, setError] = useState<string | null>(null)
  const [uploadingPhotos, setUploadingPhotos] = useState(false)

  const receiptData = useMemo(() => (submitted ? toReceiptData(submitted) : null), [submitted])

  const labelData: ProductionLabelData | null = submitted
    ? {
        outletName: submitted.outletName,
        orderNumber: submitted.order.orderNumber,
        customerName: submitted.order.customerName,
        serviceName: submitted.order.lines.map((line) => line.serviceName).join(', ') || 'Laundry',
        estimatedReadyAt: draft.estimatedReadyAt || null,
        qrCodePayload: submitted.order.qrCodePayload,
      }
    : null

  async function uploadPendingPhotos(order: PosSubmittedOrder['order']) {
    const createdItems = order.lines.flatMap((line) => line.items)
    const pending = draft.items.filter((item) => item.photoFile && item.name.trim())
    if (pending.length === 0) return

    setUploadingPhotos(true)
    try {
      for (const localItem of pending) {
        const match =
          createdItems.find(
            (item) =>
              item.name === localItem.name.trim() &&
              (localItem.itemCatalogId ? item.itemCatalogId === localItem.itemCatalogId : true) &&
              !item.photoObjectKey,
          ) ??
          createdItems.find((item) => item.name === localItem.name.trim() && !item.photoObjectKey)

        if (!match || !localItem.photoFile) continue

        await uploadPhoto.mutateAsync({
          params: { orderId: order.id, itemId: match.id },
          body: { file: localItem.photoFile },
        })
      }
    } finally {
      setUploadingPhotos(false)
    }
  }

  async function submitOrderReceipt() {
    setError(null)
    try {
      const body = buildCreateBody(draft, totals)
      const order = await createOrder.mutateAsync({ body })
      const next: PosSubmittedOrder = {
        order,
        outletName,
        outletAddress,
        outletPhone,
      }
      onSubmitted(next)
      await uploadPendingPhotos(order)
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Gagal membuat nota. Periksa data dan coba lagi.'
      setError(message)
    }
  }

  async function sendReceiptWhatsApp() {
    if (!submitted) return
    try {
      await sendWhatsApp.mutateAsync({
        params: { orderId: submitted.order.id },
      })
    } catch {
      // toast handled by hook
    }
  }

  if (submitted && receiptData && labelData) {
    return (
      <div className={cn('flex flex-col gap-5', className)}>
        <SubmittedOrderSummary submitted={submitted} />

        <section className="space-y-3">
          <h2 className="font-display text-base font-bold tracking-tight">1. Cetak nota</h2>
          <ThermalReceiptPrint data={receiptData} />
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-base font-bold tracking-tight">2. Kirim nota</h2>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button
              type="button"
              className="h-11"
              loading={sendWhatsApp.isPending}
              onClick={() => void sendReceiptWhatsApp()}
            >
              <MessageCircleIcon className="size-4" aria-hidden="true" />
              Kirim WA
            </Button>
          </div>
          <InvoicePdfView data={receiptData} />
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-base font-bold tracking-tight">3. Label produksi</h2>
          <ProductionLabelPrint data={labelData} />
        </section>

        <div className="sticky bottom-0 z-10 -mx-1 border-t border-border/60 bg-background/95 px-1 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur">
          <Button type="button" className="h-11 w-full" onClick={onNewOrder}>
            <RefreshCwIcon className="size-4" aria-hidden="true" />
            Buat order baru
          </Button>
        </div>

        {uploadingPhotos ? (
          <p className="text-sm text-muted-foreground" role="status">
            Mengunggah foto bukti item…
          </p>
        ) : null}
      </div>
    )
  }

  return (
    <div className={cn('flex flex-col gap-4', className)}>
      <FormErrorAlert message={error} />

      <OrderPreviewCard draft={draft} totals={totals} />

      <div className="sticky bottom-0 z-10 -mx-1 grid grid-cols-2 gap-2 border-t border-border/60 bg-background/95 px-1 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur">
        <Button
          type="button"
          variant="outline"
          className="h-11"
          disabled={createOrder.isPending || uploadingPhotos}
          onClick={onBack}
        >
          Kembali
        </Button>
        <Button
          type="button"
          className="h-11"
          loading={createOrder.isPending || uploadingPhotos}
          onClick={() => void submitOrderReceipt()}
        >
          Submit nota
        </Button>
      </div>
    </div>
  )
}

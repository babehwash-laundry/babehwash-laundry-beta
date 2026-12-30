import { PrinterIcon } from 'lucide-react'
import { useMemo } from 'react'
import { QrCodeSvg } from '@/components/qr/QrCodeSvg'
import { Button } from '@/components/ui/button'
import { formatCurrency, formatShortDate } from '@/lib/format'
import type { ReceiptPrintData } from '@/lib/printing/types'
import { cn } from '@/lib/utils'

export type InvoicePdfViewProps = {
  data: ReceiptPrintData
  className?: string
  /** Hide the toolbar when embedding inside an already-printed route. */
  showToolbar?: boolean
  onPrinted?: () => void
}

function formatInvoiceDate(value?: string | null): string | null {
  if (!value?.trim()) return null
  const trimmed = value.trim()
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    return formatShortDate(trimmed.slice(0, 10))
  }
  return trimmed
}

function formatQuantity(quantity: number, pricingUnit?: string | null): string {
  const rounded =
    Number.isInteger(quantity) || Math.abs(quantity - Math.round(quantity)) < 1e-9
      ? String(Math.round(quantity))
      : quantity.toFixed(2).replace(/\.?0+$/, '')
  const unit = pricingUnit?.trim()
  return unit ? `${rounded} ${unit}` : rounded
}

function InvoiceHeader({ data, issuedOn }: { data: ReceiptPrintData; issuedOn: string | null }) {
  return (
    <header className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-start sm:justify-between">
      <div className="space-y-1">
        <p className="text-sm tracking-[0.08em] text-muted-foreground uppercase">Invoice</p>
        <h2 className="text-xl font-semibold tracking-tight">{data.outletName}</h2>
        {data.outletAddress?.trim() ? (
          <p className="text-sm text-muted-foreground">{data.outletAddress.trim()}</p>
        ) : null}
        {data.outletPhone?.trim() ? (
          <p className="text-sm text-muted-foreground">{data.outletPhone.trim()}</p>
        ) : null}
      </div>
      <div className="space-y-1 text-sm sm:text-right">
        <p className="font-mono text-base font-semibold tracking-wide">{data.orderNumber}</p>
        {issuedOn ? <p className="text-muted-foreground">Tanggal {issuedOn}</p> : null}
        {data.paymentStatusLabel?.trim() ? (
          <p className="text-muted-foreground">{data.paymentStatusLabel.trim()}</p>
        ) : null}
      </div>
    </header>
  )
}

function InvoiceParties({ data }: { data: ReceiptPrintData }) {
  return (
    <section className="grid gap-4 py-5 sm:grid-cols-2">
      <div className="space-y-1">
        <p className="text-sm tracking-[0.06em] text-muted-foreground uppercase">Pelanggan</p>
        <p className="text-sm font-medium">{data.customerName}</p>
        {data.customerWhatsapp?.trim() ? (
          <p className="text-sm text-muted-foreground">{data.customerWhatsapp.trim()}</p>
        ) : null}
      </div>
      <div className="space-y-1 sm:text-right">
        {data.fulfillmentLabel?.trim() ? (
          <>
            <p className="text-sm tracking-[0.06em] text-muted-foreground uppercase">Pemenuhan</p>
            <p className="text-sm font-medium">{data.fulfillmentLabel.trim()}</p>
          </>
        ) : null}
      </div>
    </section>
  )
}

function InvoiceLinesTable({ data }: { data: ReceiptPrintData }) {
  return (
    <div className="overflow-hidden rounded-xl border border-border">
      <table className="w-full border-collapse text-left text-sm">
        <thead className="bg-muted/50 text-muted-foreground">
          <tr>
            <th className="px-3 py-2.5 font-medium">Layanan</th>
            <th className="px-3 py-2.5 font-medium">Qty</th>
            <th className="px-3 py-2.5 text-right font-medium">Jumlah</th>
          </tr>
        </thead>
        <tbody>
          {data.lines.length === 0 ? (
            <tr>
              <td className="px-3 py-3 text-muted-foreground" colSpan={3}>
                Tidak ada rincian layanan
              </td>
            </tr>
          ) : (
            data.lines.map((line, index) => (
              <tr key={`${line.serviceName}-${index}`} className="border-t border-border">
                <td className="px-3 py-3 align-top">{line.serviceName}</td>
                <td className="px-3 py-3 align-top text-muted-foreground tabular-nums">
                  {formatQuantity(line.quantity, line.pricingUnit)}
                </td>
                <td className="px-3 py-3 text-right align-top tabular-nums">
                  {formatCurrency(line.lineTotal)}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  )
}

function InvoiceNotes({ data }: { data: ReceiptPrintData }) {
  return (
    <div className="space-y-2 text-sm">
      {data.notes?.trim() ? (
        <>
          <p className="text-sm tracking-[0.06em] text-muted-foreground uppercase">Catatan</p>
          <p className="text-muted-foreground">{data.notes.trim()}</p>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">
          Babehwash Laundry — bersih, rapi, tepat waktu.
        </p>
      )}
      {data.qrCodePayload?.trim() ? (
        <div className="pt-2">
          <QrCodeSvg payload={data.qrCodePayload} size={104} />
        </div>
      ) : null}
    </div>
  )
}

function InvoiceTotals({ data, remaining }: { data: ReceiptPrintData; remaining: number }) {
  return (
    <dl className="space-y-2 rounded-xl bg-muted/40 p-4 text-sm">
      <div className="flex items-center justify-between gap-3">
        <dt className="text-muted-foreground">Subtotal</dt>
        <dd className="tabular-nums">{formatCurrency(data.subtotal)}</dd>
      </div>
      {data.discount > 0 ? (
        <div className="flex items-center justify-between gap-3">
          <dt className="text-muted-foreground">Diskon</dt>
          <dd className="tabular-nums">-{formatCurrency(data.discount)}</dd>
        </div>
      ) : null}
      {(data.tax ?? 0) > 0 ? (
        <div className="flex items-center justify-between gap-3">
          <dt className="text-muted-foreground">Pajak</dt>
          <dd className="tabular-nums">{formatCurrency(data.tax ?? 0)}</dd>
        </div>
      ) : null}
      {(data.serviceFee ?? 0) > 0 ? (
        <div className="flex items-center justify-between gap-3">
          <dt className="text-muted-foreground">Biaya layanan</dt>
          <dd className="tabular-nums">{formatCurrency(data.serviceFee ?? 0)}</dd>
        </div>
      ) : null}
      <div className="flex items-center justify-between gap-3 border-t border-border pt-2 text-base font-semibold">
        <dt>Total</dt>
        <dd className="tabular-nums">{formatCurrency(data.total)}</dd>
      </div>
      <div className="flex items-center justify-between gap-3">
        <dt className="text-muted-foreground">DP / Dibayar</dt>
        <dd className="tabular-nums">{formatCurrency(data.paidAmount)}</dd>
      </div>
      <div className="flex items-center justify-between gap-3">
        <dt className="text-muted-foreground">Sisa</dt>
        <dd className="tabular-nums">{formatCurrency(remaining)}</dd>
      </div>
    </dl>
  )
}

/** Clean A4-style invoice ready for browser Print → Save as PDF. */
export function InvoicePdfView({
  data,
  className,
  showToolbar = true,
  onPrinted,
}: InvoicePdfViewProps) {
  const printId = useMemo(
    () => `invoice-pdf-${data.orderNumber.replace(/[^a-zA-Z0-9_-]/g, '-')}`,
    [data.orderNumber],
  )
  const remaining = Math.max(0, data.total - data.paidAmount)
  const issuedOn = formatInvoiceDate(data.createdAt)

  function printInvoice() {
    const previous = document.body.getAttribute('data-print-target')
    document.body.setAttribute('data-print-target', printId)
    const cleanup = () => {
      if (previous) document.body.setAttribute('data-print-target', previous)
      else document.body.removeAttribute('data-print-target')
      window.removeEventListener('afterprint', cleanup)
    }
    window.addEventListener('afterprint', cleanup)
    window.print()
    onPrinted?.()
  }

  return (
    <div className={cn('space-y-4', className)}>
      {showToolbar ? (
        <div className="no-print flex flex-wrap items-center gap-2">
          <Button type="button" onClick={printInvoice}>
            <PrinterIcon className="size-4" aria-hidden="true" />
            Cetak / Simpan PDF
          </Button>
          <p className="text-sm text-muted-foreground">
            Gunakan dialog print browser, lalu pilih Save as PDF bila perlu.
          </p>
        </div>
      ) : null}

      <article
        id={printId}
        className="print-invoice mx-auto w-full max-w-180 rounded-2xl border border-border bg-card p-6 text-foreground shadow-xs sm:p-8"
      >
        <InvoiceHeader data={data} issuedOn={issuedOn} />

        <InvoiceParties data={data} />

        <InvoiceLinesTable data={data} />

        <section className="mt-5 grid gap-6 sm:grid-cols-[1fr_240px]">
          <InvoiceNotes data={data} />
          <InvoiceTotals data={data} remaining={remaining} />
        </section>
      </article>
    </div>
  )
}

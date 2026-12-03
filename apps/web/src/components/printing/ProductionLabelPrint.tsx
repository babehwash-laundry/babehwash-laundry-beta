import { BluetoothIcon, PrinterIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { QrCodeSvg } from '@/components/qr/QrCodeSvg'
import { Button } from '@/components/ui/button'
import {
  BluetoothPrinterError,
  detectBluetoothPrinterSupport,
  printEscPosOverBluetooth,
} from '@/lib/printing/bluetooth-printer'
import { encodeProductionLabelEscPos } from '@/lib/printing/escpos'
import type { ProductionLabelData, ThermalPaperWidth } from '@/lib/printing/types'
import { cn } from '@/lib/utils'

export type ProductionLabelPrintProps = {
  data: ProductionLabelData
  width?: ThermalPaperWidth
  className?: string
  onPrinted?: (mode: 'bluetooth' | 'browser') => void
  onPrintError?: (error: Error) => void
}

function printBrowserTarget(targetId: string) {
  const previous = document.body.getAttribute('data-print-target')
  document.body.setAttribute('data-print-target', targetId)
  const cleanup = () => {
    if (previous) document.body.setAttribute('data-print-target', previous)
    else document.body.removeAttribute('data-print-target')
    window.removeEventListener('afterprint', cleanup)
  }
  window.addEventListener('afterprint', cleanup)
  window.print()
}

/** Compact production label with outlet, order, customer, service, ETA, and QR. */
export function ProductionLabelPrint({
  data,
  width = 58,
  className,
  onPrinted,
  onPrintError,
}: ProductionLabelPrintProps) {
  const [paperWidth, setPaperWidth] = useState<ThermalPaperWidth>(width)
  const [busy, setBusy] = useState(false)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const printId = useMemo(
    () => `production-label-${data.orderNumber.replace(/[^a-zA-Z0-9_-]/g, '-')}`,
    [data.orderNumber],
  )

  const support = detectBluetoothPrinterSupport()
  const widthClass = paperWidth === 58 ? 'print-thermal-58' : 'print-thermal-80'
  const etaLabel = data.estimatedReadyAt?.trim() || null

  async function printBluetooth() {
    setBusy(true)
    setStatusMessage(null)
    try {
      if (!support.supported) {
        throw new BluetoothPrinterError(
          'unsupported',
          support.reason ?? 'Web Bluetooth tidak didukung.',
        )
      }
      const bytes = encodeProductionLabelEscPos(data, paperWidth)
      const device = await printEscPosOverBluetooth(bytes)
      setStatusMessage(`Label terkirim ke ${device.name}.`)
      onPrinted?.('bluetooth')
    } catch (error) {
      const err =
        error instanceof Error
          ? error
          : new Error('Gagal mencetak label via Bluetooth. Gunakan Print Thermal.')
      setStatusMessage(err.message)
      onPrintError?.(err)
    } finally {
      setBusy(false)
    }
  }

  function printBrowser() {
    setStatusMessage(null)
    printBrowserTarget(printId)
    onPrinted?.('browser')
  }

  return (
    <div className={cn('space-y-4', className)}>
      <div className="no-print flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-xl border border-border bg-card p-1 shadow-xs">
          {([58, 80] as const).map((value) => (
            <button
              key={value}
              type="button"
              className={cn(
                'h-9 cursor-pointer rounded-lg px-3 text-sm transition-colors',
                paperWidth === value
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
              onClick={() => setPaperWidth(value)}
            >
              {value}mm
            </button>
          ))}
        </div>
        <Button
          type="button"
          loading={busy}
          disabled={!support.supported}
          onClick={() => void printBluetooth()}
        >
          <BluetoothIcon className="size-4" aria-hidden="true" />
          Cetak Bluetooth
        </Button>
        <Button type="button" variant="secondary" onClick={printBrowser}>
          <PrinterIcon className="size-4" aria-hidden="true" />
          Print Thermal
        </Button>
      </div>

      {!support.supported ? (
        <p className="no-print text-sm text-muted-foreground">{support.reason}</p>
      ) : null}
      {statusMessage ? (
        <p className="no-print text-sm text-muted-foreground" role="status">
          {statusMessage}
        </p>
      ) : null}

      <div
        id={printId}
        className={cn(
          'mx-auto space-y-3 rounded-xl border border-border bg-white p-3 text-black shadow-xs',
          widthClass,
          paperWidth === 58 ? 'w-[58mm] max-w-[58mm]' : 'w-[80mm] max-w-[80mm]',
        )}
      >
        <div className="space-y-1 text-center">
          <p className="text-sm font-semibold tracking-tight">{data.outletName}</p>
          <p className="font-mono text-xs tracking-wide">{data.orderNumber}</p>
        </div>
        <div className="space-y-1 border-t border-dashed border-black/30 pt-2 text-[11px] leading-4">
          <p>
            <span className="text-black/60">Pelanggan</span>
            <br />
            {data.customerName}
          </p>
          <p>
            <span className="text-black/60">Layanan</span>
            <br />
            {data.serviceName}
          </p>
          {etaLabel ? (
            <p>
              <span className="text-black/60">Estimasi selesai</span>
              <br />
              {etaLabel}
            </p>
          ) : null}
        </div>
        <div className="flex flex-col items-center gap-1 pt-1">
          <QrCodeSvg payload={data.qrCodePayload} size={paperWidth === 58 ? 108 : 132} />
          <p className="font-mono text-[10px] tracking-wide text-black/70">{data.qrCodePayload}</p>
        </div>
      </div>
    </div>
  )
}

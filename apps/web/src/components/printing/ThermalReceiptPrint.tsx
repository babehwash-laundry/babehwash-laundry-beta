import { BluetoothIcon, PrinterIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { QrCodeSvg } from '@/components/qr/QrCodeSvg'
import { Button } from '@/components/ui/button'
import {
  BluetoothPrinterError,
  detectBluetoothPrinterSupport,
  getSelectedBluetoothPrinter,
  printEscPosOverBluetooth,
} from '@/lib/printing/bluetooth-printer'
import { encodeReceiptEscPos } from '@/lib/printing/escpos'
import { formatReceiptText } from '@/lib/printing/format-receipt'
import type { ReceiptPrintData, ThermalPaperWidth } from '@/lib/printing/types'
import { cn } from '@/lib/utils'

export type ThermalReceiptPrintProps = {
  data: ReceiptPrintData
  /** Default paper width for preview + Bluetooth encode. */
  width?: ThermalPaperWidth
  className?: string
  onPrinted?: (mode: 'bluetooth' | 'browser') => void
  onPrintError?: (error: Error) => void
}

function printBrowserTarget(targetId: string) {
  const node = document.getElementById(targetId)
  if (!node) return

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

/** Thermal receipt preview with Bluetooth ESC/POS + browser print fallback. */
export function ThermalReceiptPrint({
  data,
  width = 58,
  className,
  onPrinted,
  onPrintError,
}: ThermalReceiptPrintProps) {
  const [paperWidth, setPaperWidth] = useState<ThermalPaperWidth>(width)
  const [busy, setBusy] = useState(false)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const printId = useMemo(
    () => `thermal-receipt-${data.orderNumber.replace(/[^a-zA-Z0-9_-]/g, '-')}`,
    [data.orderNumber],
  )

  const support = detectBluetoothPrinterSupport()
  const selected = getSelectedBluetoothPrinter()
  const textPreview = formatReceiptText(data, paperWidth)
  const widthClass = paperWidth === 58 ? 'print-thermal-58' : 'print-thermal-80'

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
      const bytes = encodeReceiptEscPos(data, paperWidth)
      const device = await printEscPosOverBluetooth(bytes)
      setStatusMessage(`Terkirim ke ${device.name}.`)
      onPrinted?.('bluetooth')
    } catch (error) {
      const err =
        error instanceof Error
          ? error
          : new Error('Gagal mencetak via Bluetooth. Gunakan Print Thermal.')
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
      ) : selected ? (
        <p className="no-print text-sm text-muted-foreground">Printer terpilih: {selected.name}</p>
      ) : null}

      {statusMessage ? (
        <p className="no-print text-sm text-muted-foreground" role="status">
          {statusMessage}
        </p>
      ) : null}

      <div
        id={printId}
        className={cn(
          'mx-auto w-fit max-w-full overflow-x-auto rounded-xl border border-border bg-white px-4 py-4 font-mono text-[12px] leading-[1.45] text-black tabular-nums shadow-xs print:w-auto print:overflow-visible print:rounded-none print:border-0 print:p-0 print:text-[10px] print:leading-[1.3] print:shadow-none',
          widthClass,
        )}
      >
        <pre className="m-0 font-mono whitespace-pre">{textPreview}</pre>
        {data.qrCodePayload?.trim() ? (
          <div className="mt-3 flex justify-center">
            <QrCodeSvg payload={data.qrCodePayload} size={paperWidth === 58 ? 96 : 120} />
          </div>
        ) : null}
      </div>
    </div>
  )
}

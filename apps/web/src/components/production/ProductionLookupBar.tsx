import { ScanLineIcon, SearchIcon } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import { QrScannerDialog } from '@/components/qr/QrScannerDialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

export type ProductionLookupBarProps = {
  onLookup: (qrOrOrderNumber: string) => void
  disabled?: boolean
  className?: string
}

/** Order-number input plus large QR scan action for one-handed workshop use. */
export function ProductionLookupBar({ onLookup, disabled, className }: ProductionLookupBarProps) {
  const inputId = useId()
  const [orderNumber, setOrderNumber] = useState('')
  const [scannerOpen, setScannerOpen] = useState(false)

  function submitLookup(event?: FormEvent) {
    event?.preventDefault()
    const value = orderNumber.trim()
    if (!value || disabled) return
    onLookup(value)
  }

  return (
    <div className={cn('space-y-3', className)}>
      <form className="flex flex-col gap-3 sm:flex-row sm:items-end" onSubmit={submitLookup}>
        <div className="min-w-0 flex-1 space-y-2">
          <Label htmlFor={inputId}>Nomor order</Label>
          <Input
            id={inputId}
            value={orderNumber}
            placeholder="Contoh: BW-CIP-0001"
            autoComplete="off"
            inputMode="text"
            disabled={disabled}
            className="h-12 text-base"
            onChange={(event) => setOrderNumber(event.target.value)}
          />
        </div>
        <div className="flex gap-2 sm:shrink-0">
          <Button
            type="submit"
            size="lg"
            disabled={disabled || !orderNumber.trim()}
            className="min-h-12 flex-1 sm:min-w-28 sm:flex-none"
          >
            <SearchIcon className="size-4" aria-hidden="true" />
            Cari
          </Button>
          <Button
            type="button"
            size="lg"
            variant="secondary"
            disabled={disabled}
            className="min-h-12 min-w-12 flex-1 sm:flex-none sm:px-5"
            onClick={() => setScannerOpen(true)}
          >
            <ScanLineIcon className="size-5" aria-hidden="true" />
            <span className="sm:inline">Scan QR</span>
          </Button>
        </div>
      </form>

      <QrScannerDialog
        open={scannerOpen}
        onOpenChange={setScannerOpen}
        title="Scan QR produksi"
        description="Arahkan kamera ke QR pada nota atau label produksi."
        onDetected={(value) => {
          setOrderNumber(value)
          onLookup(value)
        }}
      />
    </div>
  )
}

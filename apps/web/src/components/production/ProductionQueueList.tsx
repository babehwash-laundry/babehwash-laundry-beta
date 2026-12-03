import type { ProductionQueueItemDTO } from '@babehwash-laundry-beta/shared/contracts'
import { ClipboardListIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { EmptyState, ErrorState, ResponsiveListSkeleton } from '@/components/ui/states'
import { TruncatedText } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import {
  formatProductionTimestamp,
  ORDER_STATUS_LABEL,
  orderStatusBadgeVariant,
  PRODUCTION_STAGE_LABEL,
} from './labels'

export type ProductionQueueListProps = {
  items: readonly ProductionQueueItemDTO[]
  selectedOrderId?: string | null
  isLoading?: boolean
  isError?: boolean
  errorMessage?: string
  onRetry?: () => void
  onSelect: (item: ProductionQueueItemDTO) => void
  className?: string
}

/** Compact production queue cards with status badge and next-stage hint. */
export function ProductionQueueList({
  items,
  selectedOrderId,
  isLoading,
  isError,
  errorMessage,
  onRetry,
  onSelect,
  className,
}: ProductionQueueListProps) {
  if (isLoading) {
    return (
      <ResponsiveListSkeleton
        rows={5}
        columns={2}
        ariaLabel="Memuat antrian produksi"
        className={className}
      />
    )
  }

  if (isError) {
    return (
      <ErrorState
        description={errorMessage ?? 'Antrian produksi tidak bisa dimuat.'}
        onRetry={onRetry}
        className={className}
      />
    )
  }

  if (items.length === 0) {
    return (
      <EmptyState
        icon={ClipboardListIcon}
        title="Antrian kosong"
        description="Belum ada order aktif di produksi. Cari nomor order atau scan QR untuk mulai."
        className={className}
      />
    )
  }

  return (
    <ul className={cn('flex flex-col gap-3', className)}>
      {items.map((item) => {
        const isSelected = item.orderId === selectedOrderId
        const nextStage = item.remainingStages[0]
        const progressDone = item.completedStages.length
        const progressTotal = item.completedStages.length + item.remainingStages.length

        return (
          <li key={item.orderId}>
            <button
              type="button"
              onClick={() => onSelect(item)}
              aria-pressed={isSelected}
              className={cn(
                'flex min-h-14 w-full cursor-pointer flex-col gap-2 rounded-2xl border border-border bg-card p-4 text-left shadow-xs transition-[transform,background-color,border-color] duration-150 active:scale-[0.99]',
                'hover:border-foreground/25 hover:bg-accent/40',
                isSelected && 'border-primary/50 bg-accent/50 ring-2 ring-ring/30',
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <p className="font-mono text-base font-medium tracking-tight text-foreground">
                    {item.orderNumber}
                  </p>
                  <TruncatedText className="text-sm text-muted-foreground">
                    {item.customerName || '—'}
                  </TruncatedText>
                </div>
                <Badge variant={orderStatusBadgeVariant(item.status)}>
                  {ORDER_STATUS_LABEL[item.status]}
                </Badge>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                <span>
                  Tahap {progressDone}/{progressTotal || '—'}
                  {nextStage ? ` · berikutnya ${PRODUCTION_STAGE_LABEL[nextStage]}` : ' · selesai'}
                </span>
                <span className="tabular-nums">
                  Masuk {formatProductionTimestamp(item.createdAt)}
                </span>
              </div>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

import { XIcon } from 'lucide-react'
import { useEffect, useId, useSyncExternalStore, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const emptySubscribe = () => () => {}

function useIsClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  )
}

export type ProductionOrderSheetProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  children: ReactNode
  className?: string
}

/**
 * Mobile bottom sheet / desktop modal for production order detail.
 * Lives in production/ so Task 15 can ship phone-first UX without shared Dialog changes.
 */
export function ProductionOrderSheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  className,
}: ProductionOrderSheetProps) {
  const titleId = useId()
  const descriptionId = useId()
  const isClient = useIsClient()

  useEffect(() => {
    if (!open || typeof document === 'undefined') return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onOpenChange(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onOpenChange])

  if (!isClient || !open) return null

  const sheet = (
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center md:p-4">
      <button
        type="button"
        aria-label="Tutup detail order"
        className="absolute inset-0 cursor-pointer bg-foreground/50 transition-opacity"
        onClick={() => onOpenChange(false)}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        className={cn(
          'relative z-10 flex max-h-[90svh] w-full max-w-lg flex-col overflow-hidden border border-border bg-card text-card-foreground shadow-[0_24px_56px_rgba(14,15,12,0.18)] outline-none',
          'rounded-t-[28px] md:rounded-[28px]',
          'transition-[opacity,transform] duration-300 ease-out',
          className,
        )}
      >
        <div className="flex justify-center pt-3 md:hidden">
          <button
            type="button"
            aria-label="Tutup"
            className="h-11 w-12 cursor-pointer rounded-full"
            onClick={() => onOpenChange(false)}
          >
            <span className="mx-auto block h-1.5 w-9 rounded-full bg-muted-foreground/35 shadow-xs" />
          </button>
        </div>

        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border/60 px-5 pt-2 pb-4 md:px-6 md:pt-6">
          <div className="min-w-0 space-y-1">
            <h2
              id={titleId}
              className="font-display text-xl leading-7 font-bold tracking-tight text-foreground"
            >
              {title}
            </h2>
            {description ? (
              <p id={descriptionId} className="text-sm text-muted-foreground">
                {description}
              </p>
            ) : null}
          </div>
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Tutup dialog"
            className="hidden size-10 shrink-0 md:inline-flex"
            onClick={() => onOpenChange(false)}
          >
            <XIcon className="size-4" aria-hidden="true" />
          </Button>
        </div>

        <div className="min-h-0 flex-1 scrollbar-none overflow-y-auto px-5 py-4 md:px-6 [&::-webkit-scrollbar]:hidden">
          {children}
        </div>
      </div>
    </div>
  )

  return createPortal(sheet, document.body)
}

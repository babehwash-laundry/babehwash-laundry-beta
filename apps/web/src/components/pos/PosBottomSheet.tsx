import { Dialog as DialogPrimitive } from '@base-ui/react/dialog'
import { useEffect, useId, useState, useSyncExternalStore, type ReactNode } from 'react'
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

export type PosBottomSheetProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  children?: ReactNode
  footer?: ReactNode
  className?: string
}

/** Mobile-first bottom sheet used by POS for cart summary and quick forms. */
export function PosBottomSheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  className,
}: PosBottomSheetProps) {
  const titleId = useId()
  const descriptionId = useId()
  const mounted = useIsClient()
  const [cached, setCached] = useState<{
    title: string
    description?: string
    children?: ReactNode
    footer?: ReactNode
  } | null>(null)

  useEffect(() => {
    if (!open) return
    let cancelled = false
    queueMicrotask(() => {
      if (!cancelled) {
        setCached({ title, description, children, footer })
      }
    })
    return () => {
      cancelled = true
    }
  }, [open, title, description, children, footer])

  const displayTitle = open ? title : (cached?.title ?? title)
  const displayDescription = open ? description : (cached?.description ?? description)
  const displayChildren = open ? children : (cached?.children ?? children)
  const displayFooter = open ? footer : (cached?.footer ?? footer)

  const panel = (
    <>
      <div
        className="mx-auto mt-2 mb-1 h-1.5 w-9 rounded-full bg-border sm:hidden"
        aria-hidden="true"
      />
      <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border/60 px-5 pt-3 pb-3 sm:px-6 sm:pt-5">
        <div className="min-w-0 space-y-1">
          <h2 id={titleId} className="font-display text-lg leading-6 font-bold tracking-tight">
            {displayTitle}
          </h2>
          {displayDescription ? (
            <p id={descriptionId} className="text-sm text-muted-foreground">
              {displayDescription}
            </p>
          ) : null}
        </div>
        <Button
          type="button"
          variant="outline"
          className="h-11 min-w-11 shrink-0"
          aria-label="Tutup"
          onClick={() => onOpenChange(false)}
        >
          Tutup
        </Button>
      </div>
      {displayChildren ? (
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-6">{displayChildren}</div>
      ) : null}
      {displayFooter ? (
        <div className="flex shrink-0 flex-col gap-2 border-t border-border/60 px-5 py-3 sm:flex-row sm:justify-end sm:px-6">
          {displayFooter}
        </div>
      ) : null}
    </>
  )

  if (!mounted) {
    if (!open) return null
    return (
      <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
        <div className="fixed inset-0 bg-foreground/50" aria-hidden="true" />
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          className={cn(
            'relative z-10 flex max-h-[88svh] w-full max-w-lg flex-col overflow-hidden rounded-t-[24px] border border-border bg-card text-card-foreground shadow-lg sm:rounded-[28px]',
            className,
          )}
        >
          {panel}
        </div>
      </div>
    )
  }

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Backdrop className="fixed inset-0 z-50 bg-foreground/50 transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <DialogPrimitive.Viewport className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
          <DialogPrimitive.Popup
            aria-labelledby={titleId}
            aria-describedby={displayDescription ? descriptionId : undefined}
            className={cn(
              'relative flex max-h-[88svh] w-full max-w-lg flex-col overflow-hidden rounded-t-[24px] border border-border bg-card text-card-foreground shadow-lg transition-[opacity,transform] duration-240 ease-out outline-none data-ending-style:translate-y-4 data-ending-style:opacity-0 data-starting-style:translate-y-4 data-starting-style:opacity-0 sm:rounded-[28px] sm:data-ending-style:translate-y-0 sm:data-ending-style:scale-95 sm:data-starting-style:translate-y-0 sm:data-starting-style:scale-95',
              className,
            )}
          >
            {panel}
          </DialogPrimitive.Popup>
        </DialogPrimitive.Viewport>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

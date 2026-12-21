import { Dialog as DialogPrimitive } from '@base-ui/react/dialog'
import { TriangleAlertIcon, XIcon } from 'lucide-react'
import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type HTMLAttributes,
  type ReactNode,
  type RefObject,
} from 'react'
import { Button } from '@/components/ui/button'
import { formatCurrency } from '@/lib/format'
import { cn } from '@/lib/utils'

const emptySubscribe = () => () => {}

function useIsClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  )
}

export type DialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  children?: ReactNode
  footer?: ReactNode
  className?: string
  initialFocusRef?: RefObject<HTMLElement | null>
  role?: 'dialog' | 'alertdialog'
}

type CachedDialogContent = {
  title: string
  description?: string
  children?: ReactNode
  footer?: ReactNode
}

function DialogInnerContent({
  titleId,
  descriptionId,
  display,
  role,
  onClose,
}: {
  titleId: string
  descriptionId: string
  display: CachedDialogContent
  role: 'dialog' | 'alertdialog'
  onClose: () => void
}) {
  return (
    <>
      <div
        data-slot="dialog-header"
        className={cn(
          'flex shrink-0 items-start justify-between gap-4 px-6 pt-6 sm:px-7 sm:pt-7',
          display.children ? 'border-b border-border/60 pb-4' : 'pb-2',
        )}
      >
        <div className="min-w-0 space-y-1.5">
          <h2
            id={titleId}
            className="font-display text-xl leading-7 font-bold tracking-tight text-foreground sm:text-2xl"
          >
            {display.title}
          </h2>
          {display.description ? (
            <p id={descriptionId} className="text-sm text-muted-foreground">
              {display.description}
            </p>
          ) : null}
        </div>
        {role === 'dialog' ? (
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Tutup dialog"
            className="size-10 shrink-0"
            onClick={onClose}
          >
            <XIcon className="size-4" aria-hidden="true" />
          </Button>
        ) : null}
      </div>
      {display.children ? (
        <div
          data-slot="dialog-body"
          className="min-h-0 flex-1 scrollbar-none overflow-y-auto px-6 py-4 sm:px-7 sm:py-5 [&::-webkit-scrollbar]:hidden"
        >
          {display.children}
        </div>
      ) : null}
      {display.footer ? (
        <div
          data-slot="dialog-footer"
          className={cn(
            'flex shrink-0 flex-wrap justify-end gap-2 px-6 py-4 sm:px-7',
            display.children && 'border-t border-border/60',
          )}
        >
          {display.footer}
        </div>
      ) : null}
    </>
  )
}

function DialogSsrFallback({
  role,
  titleId,
  descriptionId,
  hasDescription,
  className,
  innerContent,
}: {
  role: 'dialog' | 'alertdialog'
  titleId: string
  descriptionId: string
  hasDescription: boolean
  className?: string
  innerContent: ReactNode
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className={cn('fixed inset-0 bg-foreground/50', role === 'dialog' && 'cursor-pointer')}
        aria-hidden="true"
      />
      <div
        data-slot="dialog-content"
        role={role}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={hasDescription ? descriptionId : undefined}
        tabIndex={-1}
        className={cn(
          'relative z-10 flex max-h-[90svh] w-full max-w-125 flex-col overflow-hidden rounded-tactile border border-border bg-card text-card-foreground shadow-[0_24px_56px_rgba(14,15,12,0.18)] outline-none',
          className,
        )}
      >
        {innerContent}
      </div>
    </div>
  )
}

export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  className,
  initialFocusRef,
  role = 'dialog',
}: DialogProps) {
  const titleId = useId()
  const descriptionId = useId()
  const mounted = useIsClient()
  const [cachedContent, setCachedContent] = useState<CachedDialogContent | null>(null)

  useEffect(() => {
    if (!open) return
    let cancelled = false
    queueMicrotask(() => {
      if (!cancelled) {
        setCachedContent({ title, description, children, footer })
      }
    })
    return () => {
      cancelled = true
    }
  }, [open, title, description, children, footer])

  const display: CachedDialogContent = open
    ? { title, description, children, footer }
    : (cachedContent ?? { title, description, children, footer })

  const innerContent = (
    <DialogInnerContent
      titleId={titleId}
      descriptionId={descriptionId}
      display={display}
      role={role}
      onClose={() => onOpenChange(false)}
    />
  )

  if (!mounted) {
    if (!open) return null
    return (
      <DialogSsrFallback
        role={role}
        titleId={titleId}
        descriptionId={descriptionId}
        hasDescription={Boolean(description)}
        className={className}
        innerContent={innerContent}
      />
    )
  }

  return (
    <DialogPrimitive.Root
      open={open}
      disablePointerDismissal={role === 'alertdialog'}
      onOpenChange={(nextOpen) => onOpenChange(nextOpen)}
      onOpenChangeComplete={(nextOpen) => {
        if (!nextOpen) setCachedContent(null)
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Backdrop
          data-slot="dialog-overlay"
          className={cn(
            'fixed inset-0 z-50 bg-foreground/50 duration-100 motion-reduce:animate-none data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0',
            role === 'dialog' && 'cursor-pointer',
          )}
        />
        <DialogPrimitive.Viewport className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <DialogPrimitive.Popup
            data-slot="dialog-content"
            role={role}
            aria-labelledby={titleId}
            aria-describedby={description ? descriptionId : undefined}
            initialFocus={initialFocusRef}
            className={cn(
              'relative flex max-h-[90svh] w-full max-w-125 flex-col overflow-hidden rounded-tactile border border-border bg-card text-card-foreground shadow-[0_24px_56px_rgba(14,15,12,0.18)] duration-100 outline-none motion-reduce:animate-none data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95',
              className,
            )}
          >
            {innerContent}
          </DialogPrimitive.Popup>
        </DialogPrimitive.Viewport>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

export function DialogFooter({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('mt-6 flex flex-wrap justify-end gap-2', className)} {...props} />
}

export type ConfirmDeleteDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  itemName: string
  amountMinor?: number | bigint | string
  amount?: number | bigint | string
  amountLabel?: string
  impactText?: string
  confirmLabel?: string
  cancelLabel?: string
  loading?: boolean
  onConfirm: () => void | Promise<void>
}

export function ConfirmDeleteDialog({
  open,
  onOpenChange,
  title,
  itemName,
  amountMinor,
  amount,
  amountLabel,
  impactText = 'akan dihapus permanen.',
  confirmLabel = 'Hapus',
  cancelLabel = 'Batal',
  loading = false,
  onConfirm,
}: ConfirmDeleteDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null)
  const rawAmount = amountMinor !== undefined ? amountMinor : amount
  const formattedAmount = amountLabel?.trim()
    ? amountLabel.trim()
    : rawAmount !== undefined
      ? formatCurrency(rawAmount)
      : null

  const resolvedImpactText = /^[a-z]/.test(impactText) ? `Item di atas ${impactText}` : impactText
  const resolvedConfirmLabel =
    confirmLabel === 'Hapus' && /^hapus\s+/i.test(title)
      ? title.replace(/\?+$/, '').trim()
      : confirmLabel
  const confirmButtonText = loading ? 'Menghapus...' : resolvedConfirmLabel
  const amountSummaryNode = formattedAmount ? (
    <p className="shrink-0 font-display text-base font-bold tracking-[-0.02em] text-foreground tabular-nums">
      {formattedAmount}
    </p>
  ) : null

  return (
    <Dialog
      open={open}
      role="alertdialog"
      title={title}
      initialFocusRef={cancelRef}
      footer={
        <div className="grid w-full grid-cols-2 gap-2.5">
          <Button
            ref={cancelRef}
            type="button"
            variant="outline"
            disabled={loading}
            onClick={() => onOpenChange(false)}
          >
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant="destructive"
            loading={loading}
            onClick={() => void onConfirm()}
          >
            {confirmButtonText}
          </Button>
        </div>
      }
      className="max-w-md"
      onOpenChange={(nextOpen) => {
        if (!loading) onOpenChange(nextOpen)
      }}
    >
      <div className="space-y-3.5">
        <div className="rounded-tactile border border-border bg-muted/40 px-4 py-3.5">
          <span className="sr-only">Ringkasan penghapusan</span>
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-tactile bg-destructive-soft text-destructive">
                <TriangleAlertIcon className="size-4" aria-hidden="true" />
              </div>
              <p className="min-w-0 text-sm leading-snug font-semibold break-words text-foreground">
                {itemName}
              </p>
            </div>
            {amountSummaryNode}
          </div>
        </div>
        <p className="text-sm leading-relaxed text-muted-foreground">{resolvedImpactText}</p>
      </div>
    </Dialog>
  )
}

export type FormDialogFooterProps = {
  formId: string
  submitLabel: string
  cancelLabel?: string
  loading?: boolean
  disabled?: boolean
  onCancel: () => void
}

/**
 * Standard cancel and submit button pair for form dialogs.
 */
export function FormDialogFooter({
  formId,
  submitLabel,
  cancelLabel = 'Batal',
  loading = false,
  disabled = false,
  onCancel,
}: FormDialogFooterProps) {
  return (
    <>
      <Button
        type="button"
        variant="outline"
        disabled={Boolean(loading || disabled)}
        onClick={onCancel}
      >
        {cancelLabel}
      </Button>
      <Button type="submit" form={formId} loading={loading} disabled={disabled}>
        {submitLabel}
      </Button>
    </>
  )
}

export type BlockedDeleteDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  deactivateLabel?: string
  loading?: boolean
  onDeactivate: () => void
}

/**
 * Alert dialog shown when deleting an item is blocked, offering deactivation instead.
 */
export function BlockedDeleteDialog({
  open,
  onOpenChange,
  title,
  description,
  deactivateLabel = 'Nonaktifkan',
  loading = false,
  onDeactivate,
}: BlockedDeleteDialogProps) {
  return (
    <Dialog
      open={open}
      role="alertdialog"
      title={title}
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            disabled={loading}
            onClick={() => onOpenChange(false)}
          >
            Tutup
          </Button>
          <Button type="button" loading={loading} onClick={onDeactivate}>
            {deactivateLabel}
          </Button>
        </>
      }
      onOpenChange={(nextOpen) => {
        if (!loading) onOpenChange(nextOpen)
      }}
    >
      <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>
    </Dialog>
  )
}

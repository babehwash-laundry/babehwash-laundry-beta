import { getAppLocale } from '@babehwash-laundry-beta/shared/locale'
import { Checkbox as CheckboxPrimitive } from '@base-ui/react/checkbox'
import { Dialog as DialogPrimitive } from '@base-ui/react/dialog'
import { CheckIcon, ShieldAlertIcon, Trash2Icon, XIcon } from 'lucide-react'
import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type RefObject,
} from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { formatCurrency } from '@/lib/format'
import { cn } from '@/lib/utils'

const dialogCopy = {
  id: {
    closeDialog: 'Tutup dialog',
    close: 'Tutup',
    confirmDelete: 'Hapus',
    cancel: 'Batal',
    impactText: 'akan dihapus permanen.',
    deleteSummary: 'Ringkasan penghapusan',
    deactivate: 'Nonaktifkan',
    deleting: 'Menghapus...',
    typePrefix: 'Ketik',
    typeSuffix: 'untuk melanjutkan',
    impactPrefix: 'Item di atas',
  },
  en: {
    closeDialog: 'Close dialog',
    close: 'Close',
    confirmDelete: 'Delete',
    cancel: 'Cancel',
    impactText: 'will be permanently deleted.',
    deleteSummary: 'Deletion summary',
    deactivate: 'Deactivate',
    deleting: 'Deleting...',
    typePrefix: 'Type',
    typeSuffix: 'to continue',
    impactPrefix: 'The item above',
  },
} as const

function getDialogLocale(): keyof typeof dialogCopy {
  return getAppLocale().startsWith('en') ? 'en' : 'id'
}

const emptySubscribe = () => () => {}

function useIsClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  )
}

export type DialogTone = 'default' | 'info' | 'warning' | 'destructive'

export type DialogLayout = 'default' | 'centered'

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
  /** Semantic color of the visual cue. Only visible when `icon` is provided. */
  tone?: DialogTone
  /** Visual cue shown above (centered) or beside (default) the title. */
  icon?: ReactNode
  /** Soft halo around the icon badge. Defaults to `true` when an icon is shown. */
  showIconRing?: boolean
  /** `centered` stacks a top icon with centered copy, suited to compact alerts. */
  layout?: DialogLayout
}

type CachedDialogContent = {
  title: string
  description?: string
  children?: ReactNode
  footer?: ReactNode
}

const toneStyles: Record<
  DialogTone,
  {
    halo: string
    badge: string
    rings: readonly [string, string, string, string]
    bubbleFill: string
    bubbleOutline: string
  }
> = {
  default: {
    halo: 'bg-muted/70',
    badge: 'border-border bg-muted text-foreground',
    rings: [
      'border-foreground/15',
      'border-foreground/10',
      'border-foreground/7',
      'border-foreground/4',
    ],
    bubbleFill: 'bg-foreground/14',
    bubbleOutline: 'border border-foreground/18 bg-foreground/6',
  },
  info: {
    halo: 'bg-info-soft/70',
    badge: 'border-info/25 bg-info-soft text-info',
    rings: ['border-info/25', 'border-info/18', 'border-info/12', 'border-info/6'],
    bubbleFill: 'bg-info/20',
    bubbleOutline: 'border border-info/24 bg-info/8',
  },
  warning: {
    halo: 'bg-warning-soft/70',
    badge: 'border-warning/25 bg-warning-soft text-warning',
    rings: ['border-warning/30', 'border-warning/20', 'border-warning/14', 'border-warning/7'],
    bubbleFill: 'bg-warning/22',
    bubbleOutline: 'border border-warning/26 bg-warning/10',
  },
  destructive: {
    halo: 'bg-destructive-soft/80',
    badge: 'border-destructive/25 bg-destructive-soft text-destructive',
    rings: [
      'border-destructive/30',
      'border-destructive/20',
      'border-destructive/14',
      'border-destructive/8',
    ],
    bubbleFill: 'bg-destructive/20',
    bubbleOutline: 'border border-destructive/24 bg-destructive/8',
  },
}

const signalRingSizes = ['size-24', 'size-38', 'size-52', 'size-66'] as const

const signalBubbles: readonly {
  x: number
  y: number
  sizeClass: string
  outlined?: boolean
  opacityClass?: string
}[] = [
  // Inner band between halo (r=32) and ring 1 (r=48)
  { x: 108, y: 92, sizeClass: 'size-1.5', opacityClass: 'opacity-80' },
  { x: 164, y: 104, sizeClass: 'size-1', opacityClass: 'opacity-70' },
  { x: 102, y: 160, sizeClass: 'size-1', opacityClass: 'opacity-75' },
  { x: 160, y: 156, sizeClass: 'size-1.5', outlined: true, opacityClass: 'opacity-70' },
  // Outer band between ring 1 (r=48) and ring 2 (r=76)
  { x: 146, y: 68, sizeClass: 'size-2', outlined: true, opacityClass: 'opacity-65' },
  { x: 112, y: 74, sizeClass: 'size-1', opacityClass: 'opacity-55' },
  { x: 82, y: 86, sizeClass: 'size-1.5', opacityClass: 'opacity-65' },
  { x: 66, y: 128, sizeClass: 'size-1', opacityClass: 'opacity-60' },
  { x: 190, y: 122, sizeClass: 'size-1.5', opacityClass: 'opacity-60' },
  { x: 124, y: 184, sizeClass: 'size-1', opacityClass: 'opacity-50' },
  { x: 174, y: 174, sizeClass: 'size-1.5', outlined: true, opacityClass: 'opacity-55' },
  { x: 80, y: 170, sizeClass: 'size-2', outlined: true, opacityClass: 'opacity-50' },
]

function DialogIcon({
  icon,
  tone,
  showRing,
  centered,
}: {
  icon: ReactNode
  tone: DialogTone
  showRing: boolean
  centered: boolean
}) {
  const styles = toneStyles[tone]
  const badge = (
    <div
      data-slot="dialog-icon"
      data-tone={tone}
      aria-hidden="true"
      className={cn(
        'relative z-10 flex shrink-0 items-center justify-center rounded-full border [&_svg]:size-5',
        centered ? 'size-12' : 'size-10',
        styles.badge,
      )}
    >
      {icon}
    </div>
  )

  if (!showRing) return badge

  return (
    <div
      data-slot="dialog-icon-ring"
      className={cn(
        'relative flex shrink-0 items-center justify-center',
        centered ? 'size-16' : 'size-12',
      )}
    >
      <div
        data-slot="dialog-signal-pattern"
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute top-1/2 left-1/2 flex size-66 -translate-x-1/2 -translate-y-1/2 items-center justify-center select-none',
          centered
            ? '[mask-image:radial-gradient(circle,black_42%,transparent_96%)]'
            : '[mask-image:radial-gradient(circle,black_38%,transparent_94%)]',
        )}
      >
        <span
          className={cn('absolute rounded-full', centered ? 'size-16' : 'size-14', styles.halo)}
        />
        {signalRingSizes.map((ringSize, index) => (
          <span
            key={ringSize}
            className={cn('absolute rounded-full border', ringSize, styles.rings[index])}
          />
        ))}
        <span data-slot="dialog-signal-bubbles" className="contents">
          {signalBubbles.map((bubble) => (
            <span
              key={`${bubble.x}-${bubble.y}`}
              style={{ left: bubble.x, top: bubble.y }}
              className={cn(
                'absolute -translate-x-1/2 -translate-y-1/2 rounded-full',
                bubble.sizeClass,
                bubble.outlined ? styles.bubbleOutline : styles.bubbleFill,
                bubble.opacityClass,
              )}
            />
          ))}
        </span>
      </div>
      {badge}
    </div>
  )
}

function DialogInnerContent({
  titleId,
  descriptionId,
  display,
  role,
  tone,
  icon,
  showIconRing,
  layout,
  onClose,
}: {
  titleId: string
  descriptionId: string
  display: CachedDialogContent
  role: 'dialog' | 'alertdialog'
  tone: DialogTone
  icon?: ReactNode
  showIconRing: boolean
  layout: DialogLayout
  onClose: () => void
}) {
  const copy = dialogCopy[getDialogLocale()]
  const centered = layout === 'centered'
  const hasBody = Boolean(display.children)
  const iconNode = icon ? (
    <DialogIcon icon={icon} tone={tone} showRing={showIconRing} centered={centered} />
  ) : null

  return (
    <>
      <div
        data-slot="dialog-header"
        data-layout={layout}
        className={cn(
          'relative flex shrink-0 gap-4 overflow-hidden px-6 sm:px-7',
          centered ? 'flex-col items-center pt-8 text-center sm:pt-9' : 'items-start pt-6 sm:pt-7',
          !centered && hasBody ? 'border-b border-border/60 pb-4' : 'pb-2',
        )}
      >
        {iconNode}
        <div className={cn('relative z-10 min-w-0 space-y-1.5', !centered && 'flex-1')}>
          <h2
            id={titleId}
            className={cn(
              'font-display leading-snug font-bold tracking-tight text-balance text-foreground',
              centered ? 'text-lg sm:text-xl' : 'text-xl',
            )}
          >
            {display.title}
          </h2>
          {display.description ? (
            <p id={descriptionId} className="text-sm leading-relaxed text-muted-foreground">
              {display.description}
            </p>
          ) : null}
        </div>
        {role === 'dialog' && !display.footer ? (
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={copy.closeDialog}
            className={cn(
              'relative z-10 shrink-0',
              centered && 'absolute top-3 right-3 sm:top-4 sm:right-4',
            )}
            onClick={onClose}
          >
            <XIcon className="size-4" aria-hidden="true" />
          </Button>
        ) : null}
      </div>
      {display.children ? (
        <div
          data-slot="dialog-body"
          className="min-h-0 flex-1 scroll-fade-y scrollbar-none overflow-y-auto px-6 py-4 sm:px-7 sm:py-5 [&::-webkit-scrollbar]:hidden"
        >
          {display.children}
        </div>
      ) : null}
      {display.footer ? (
        <div
          data-slot="dialog-footer"
          className={cn(
            'flex shrink-0 flex-wrap justify-end gap-2.5 px-6 py-4 sm:px-7',
            hasBody && 'border-t border-border/60',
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
        className={cn(
          'fixed inset-0 bg-black/50 dark:bg-black/70',
          role === 'dialog' && 'cursor-pointer',
        )}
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

/**
 * Reserved for alert/confirmation dialogs (`ConfirmDeleteDialog`, `BlockedDeleteDialog`).
 * Forms and detail panels should use `FormDrawer` (`@/components/ui/drawer`).
 */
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
  tone = 'default',
  icon,
  showIconRing = true,
  layout = 'default',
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
      tone={tone}
      icon={icon}
      showIconRing={showIconRing}
      layout={layout}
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
            'fixed inset-0 z-50 bg-black/50 duration-100 motion-reduce:animate-none dark:bg-black/70 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0',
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

function ConfirmTextField({
  expectedText,
  label,
  placeholder,
  value,
  disabled,
  onValueChange,
}: {
  expectedText: string
  label?: string
  placeholder?: string
  value: string
  disabled: boolean
  onValueChange: (value: string) => void
}) {
  const inputId = useId()
  const copy = dialogCopy[getDialogLocale()]

  return (
    <div className="space-y-2">
      <Label htmlFor={inputId}>
        {label ?? (
          <>
            {copy.typePrefix} <span className="font-bold">{expectedText}</span> {copy.typeSuffix}
          </>
        )}
      </Label>
      <Input
        id={inputId}
        value={value}
        placeholder={placeholder ?? expectedText}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        disabled={disabled}
        onChange={(event) => onValueChange(event.target.value)}
      />
    </div>
  )
}

function ConfirmCheckboxField({
  label,
  checked,
  disabled,
  onCheckedChange,
}: {
  label: string
  checked: boolean
  disabled: boolean
  onCheckedChange: (checked: boolean) => void
}) {
  return (
    <Label className="flex cursor-pointer items-start gap-3 font-medium">
      <CheckboxPrimitive.Root
        checked={checked}
        disabled={disabled}
        onCheckedChange={onCheckedChange}
        className="mt-0.5 flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-tactile border border-input bg-card text-destructive-foreground transition-colors outline-none hover:border-foreground/40 focus-visible:ring-2 focus-visible:ring-ring/25 data-checked:border-destructive data-checked:bg-destructive data-disabled:cursor-not-allowed data-disabled:opacity-60"
      >
        <CheckboxPrimitive.Indicator className="flex items-center justify-center">
          <CheckIcon className="size-3.5" aria-hidden="true" />
        </CheckboxPrimitive.Indicator>
      </CheckboxPrimitive.Root>
      <span className="min-w-0 text-sm leading-5">{label}</span>
    </Label>
  )
}

function resolveAmountSummary({
  amountMinor,
  amount,
  amountLabel,
}: Pick<ConfirmDeleteDialogProps, 'amountMinor' | 'amount' | 'amountLabel'>): string | null {
  const label = amountLabel?.trim()
  if (label) return label
  const rawAmount = amountMinor !== undefined ? amountMinor : amount
  return rawAmount !== undefined ? formatCurrency(rawAmount) : null
}

function resolveConfirmLabel(confirmLabel: string, title: string, defaultDelete: string): string {
  return confirmLabel === defaultDelete && /^(?:hapus|delete)\s+/i.test(title)
    ? title.replace(/\?+$/, '').trim()
    : confirmLabel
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
  /** Require the user to type this exact text (trimmed) before the confirm button unlocks. */
  confirmText?: string
  confirmTextLabel?: string
  confirmTextPlaceholder?: string
  /** Require the user to tick this acknowledgement before the confirm button unlocks. */
  confirmCheckboxLabel?: string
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
  impactText,
  confirmLabel,
  cancelLabel,
  loading = false,
  confirmText,
  confirmTextLabel,
  confirmTextPlaceholder,
  confirmCheckboxLabel,
  onConfirm,
}: ConfirmDeleteDialogProps) {
  const copy = dialogCopy[getDialogLocale()]
  const resolvedImpactInput = impactText ?? copy.impactText
  const resolvedConfirmInput = confirmLabel ?? copy.confirmDelete
  const resolvedCancelLabel = cancelLabel ?? copy.cancel
  const cancelRef = useRef<HTMLButtonElement>(null)
  const [typedText, setTypedText] = useState('')
  const [acknowledged, setAcknowledged] = useState(false)
  const [wasOpen, setWasOpen] = useState(open)

  if (wasOpen !== open) {
    setWasOpen(open)
    if (!open) {
      setTypedText('')
      setAcknowledged(false)
    }
  }

  const expectedText = confirmText?.trim()
  const textSatisfied = !expectedText || typedText.trim() === expectedText
  const checkboxSatisfied = !confirmCheckboxLabel || acknowledged
  const canConfirm = textSatisfied && checkboxSatisfied

  const formattedAmount = resolveAmountSummary({ amountMinor, amount, amountLabel })
  const resolvedImpactText = /^[a-z]/.test(resolvedImpactInput)
    ? `${copy.impactPrefix} ${resolvedImpactInput}`
    : resolvedImpactInput
  const resolvedConfirmLabel = resolveConfirmLabel(resolvedConfirmInput, title, copy.confirmDelete)
  const confirmButtonText = loading ? copy.deleting : resolvedConfirmLabel
  const amountSummaryNode = formattedAmount ? (
    <p className="font-display text-lg font-bold tracking-[-0.02em] text-foreground tabular-nums">
      {formattedAmount}
    </p>
  ) : null

  return (
    <Dialog
      open={open}
      role="alertdialog"
      layout="centered"
      tone="destructive"
      icon={<Trash2Icon />}
      title={title}
      initialFocusRef={cancelRef}
      footer={
        <div className="flex w-full flex-col-reverse gap-2.5 sm:grid sm:grid-cols-2">
          <Button
            ref={cancelRef}
            type="button"
            variant="outline"
            disabled={loading}
            onClick={() => onOpenChange(false)}
          >
            {resolvedCancelLabel}
          </Button>
          <Button
            type="button"
            variant="destructive"
            loading={loading}
            disabled={!canConfirm}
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
      <div className="space-y-4">
        <div className="rounded-tactile border border-border/60 bg-muted/40 px-4 py-3.5">
          <span className="sr-only">{copy.deleteSummary}</span>
          <div className="flex flex-col gap-1">
            <p className="min-w-0 text-sm leading-snug font-semibold break-words text-foreground">
              {itemName}
            </p>
            {amountSummaryNode}
          </div>
        </div>
        <p className="text-sm leading-relaxed text-muted-foreground">{resolvedImpactText}</p>
        {expectedText ? (
          <ConfirmTextField
            expectedText={expectedText}
            label={confirmTextLabel}
            placeholder={confirmTextPlaceholder}
            value={typedText}
            disabled={loading}
            onValueChange={setTypedText}
          />
        ) : null}
        {confirmCheckboxLabel ? (
          <ConfirmCheckboxField
            label={confirmCheckboxLabel}
            checked={acknowledged}
            disabled={loading}
            onCheckedChange={setAcknowledged}
          />
        ) : null}
      </div>
    </Dialog>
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
  deactivateLabel,
  loading = false,
  onDeactivate,
}: BlockedDeleteDialogProps) {
  const copy = dialogCopy[getDialogLocale()]
  const resolvedDeactivateLabel = deactivateLabel ?? copy.deactivate

  return (
    <Dialog
      open={open}
      role="alertdialog"
      layout="centered"
      tone="warning"
      icon={<ShieldAlertIcon />}
      title={title}
      description={description}
      footer={
        <div className="flex w-full flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            disabled={loading}
            onClick={() => onOpenChange(false)}
          >
            {copy.close}
          </Button>
          <Button type="button" loading={loading} onClick={onDeactivate}>
            {resolvedDeactivateLabel}
          </Button>
        </div>
      }
      className="max-w-md"
      onOpenChange={(nextOpen) => {
        if (!loading) onOpenChange(nextOpen)
      }}
    />
  )
}

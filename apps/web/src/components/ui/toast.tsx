import { useSelector } from '@legendapp/state/react'
import { cn } from '@/lib/utils'
import { dismissToast, toastStore, type ToastItem, type ToastVariant } from '@/stores/toast'

const VARIANT_CLASS: Record<ToastVariant, string> = {
  success: 'border-success/30 bg-success-soft text-success',
  destructive: 'border-destructive/30 bg-destructive-soft text-destructive',
  warning: 'border-warning/30 bg-warning-soft text-warning',
  info: 'border-info/30 bg-info-soft text-info',
}

export function ToastList({
  items,
  onDismiss,
}: {
  items: ReadonlyArray<ToastItem>
  onDismiss: (id: string) => void
}) {
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4"
    >
      {items.map((item) => (
        <div
          key={item.id}
          role={item.variant === 'destructive' ? 'alert' : 'status'}
          data-variant={item.variant}
          className={cn(
            'pointer-events-auto flex w-full max-w-sm animate-in items-start gap-3 rounded-tactile border px-4 py-3 text-sm font-medium shadow-lg fade-in slide-in-from-bottom-2',
            VARIANT_CLASS[item.variant],
          )}
        >
          <p className="flex-1">{item.message}</p>
          <button
            type="button"
            aria-label="Tutup notifikasi"
            onClick={() => onDismiss(item.id)}
            className="-my-1 -mr-2 inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-4xl hover:bg-black/5"
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>
      ))}
    </div>
  )
}

export function Toaster() {
  const items = useSelector(() => toastStore.items.get() as ToastItem[])
  return <ToastList items={items} onDismiss={dismissToast} />
}

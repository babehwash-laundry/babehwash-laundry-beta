import type { DeliveryTaskDTO } from '@babehwash-laundry-beta/shared/contracts'
import { Dialog as DialogPrimitive } from '@base-ui/react/dialog'
import { CameraIcon, ImageIcon, XIcon } from 'lucide-react'
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
} from 'react'
import {
  Attachment,
  AttachmentContent,
  AttachmentDescription,
  AttachmentMedia,
  AttachmentTitle,
  AttachmentTrigger,
} from '@/components/ui/attachment'
import { Button } from '@/components/ui/button'
import { CurrencyInput } from '@/components/ui/currency-input'
import { FormErrorAlert, FormField } from '@/components/ui/field'
import { SimpleSelect, type SelectOption } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useCompleteDeliveryTask, useUploadDeliveryProof } from '@/hooks/api/useDeliveries'
import { usePaymentMethodList } from '@/hooks/api/useMasterData'
import { formatCurrency, formatCurrencyInput, parseCurrencyInput } from '@/lib/format'
import { cn } from '@/lib/utils'

const emptySubscribe = () => () => {}

function useIsClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  )
}

export type CompleteDeliverySheetProps = {
  open: boolean
  task: DeliveryTaskDTO | null
  organizationId?: string | null
  onOpenChange: (open: boolean) => void
}

type CompleteDeliveryFormProps = {
  task: DeliveryTaskDTO
  organizationId?: string | null
  formId: string
  isBusy: boolean
  error: string | null
  onError: (message: string | null) => void
  onBusyChange: (busy: boolean) => void
  onCompleted: () => void
}

function CompleteDeliveryForm({
  task,
  organizationId,
  formId,
  isBusy,
  error,
  onError,
  onBusyChange,
  onCompleted,
}: CompleteDeliveryFormProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const completeMutation = useCompleteDeliveryTask()
  const uploadMutation = useUploadDeliveryProof()
  const paymentMethodsQuery = usePaymentMethodList({
    organizationId,
    page: 1,
    pageSize: 100,
    enabled: true,
  })

  const codAmount = task.codAmount ?? 0
  const requiresCod = codAmount > 0

  const methodOptions = useMemo<SelectOption[]>(() => {
    const items = paymentMethodsQuery.data?.items ?? []
    return items
      .filter((method) => method.isActive)
      .map((method) => ({ value: method.id, label: method.name }))
  }, [paymentMethodsQuery.data?.items])

  const defaultMethodId = methodOptions[0]?.value ?? ''
  const defaultAmount = requiresCod ? formatCurrencyInput(String(codAmount)) : ''

  const [proofFile, setProofFile] = useState<File | null>(null)
  const [paymentMethodId, setPaymentMethodId] = useState(defaultMethodId)
  const [amountInput, setAmountInput] = useState(defaultAmount)
  const [notes, setNotes] = useState('')

  const selectedMethodId = paymentMethodId || defaultMethodId
  const previewUrl = useMemo(() => (proofFile ? URL.createObjectURL(proofFile) : null), [proofFile])

  useEffect(() => {
    if (!previewUrl) return
    return () => URL.revokeObjectURL(previewUrl)
  }, [previewUrl])

  function selectProofFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null
    event.target.value = ''
    if (!file) return
    if (!file.type.startsWith('image/')) {
      onError('Bukti harus berupa foto JPEG, PNG, atau WebP.')
      return
    }
    onError(null)
    setProofFile(file)
  }

  async function submitCompletion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    let proofPhotoObjectKey = task.proofPhotoObjectKey ?? undefined

    onBusyChange(true)
    try {
      if (proofFile) {
        const uploaded = await uploadMutation.mutateAsync({
          params: { taskId: task.id, organizationId },
          body: { file: proofFile },
        })
        proofPhotoObjectKey = uploaded.proofPhotoObjectKey ?? proofPhotoObjectKey
      }

      if (requiresCod) {
        const amount = Number(parseCurrencyInput(amountInput))
        if (!selectedMethodId) {
          onError('Pilih metode pelunasan COD.')
          return
        }
        if (!Number.isFinite(amount) || amount < 1) {
          onError('Nominal COD minimal Rp 1.')
          return
        }
      }

      onError(null)
      const amount = Number(parseCurrencyInput(amountInput))

      await completeMutation.mutateAsync({
        params: { taskId: task.id, organizationId },
        body: {
          status: 'completed',
          proofPhotoObjectKey,
          notes: notes.trim() || undefined,
          ...(requiresCod
            ? {
                codPayment: {
                  paymentMethodId: selectedMethodId,
                  amount,
                  note: notes.trim() || undefined,
                },
              }
            : {}),
        },
      })
      onCompleted()
    } catch {
      // Toast handled by mutation hooks.
    } finally {
      onBusyChange(false)
    }
  }

  return (
    <form id={formId} className="flex flex-col gap-4" onSubmit={(e) => void submitCompletion(e)}>
      <FormErrorAlert message={error} />

      <div className="space-y-2">
        <p className="text-sm font-medium text-foreground">Foto bukti serah-terima</p>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/*"
          capture="environment"
          className="sr-only"
          onChange={selectProofFile}
        />
        <Attachment
          state={proofFile || task.proofPhotoObjectKey ? 'done' : 'idle'}
          className="w-full max-w-none"
        >
          <AttachmentMedia variant={previewUrl ? 'image' : 'icon'}>
            {previewUrl ? (
              <img src={previewUrl} alt="Pratinjau bukti" />
            ) : (
              <CameraIcon className="size-5" aria-hidden="true" />
            )}
          </AttachmentMedia>
          <AttachmentContent>
            <AttachmentTitle>
              {proofFile?.name ??
                (task.proofPhotoObjectKey ? 'Bukti sudah tersimpan' : 'Ambil atau unggah foto')}
            </AttachmentTitle>
            <AttachmentDescription>JPEG, PNG, atau WebP · maks. 2 MB</AttachmentDescription>
          </AttachmentContent>
          <AttachmentTrigger
            aria-label="Pilih foto bukti"
            onClick={() => fileInputRef.current?.click()}
          />
        </Attachment>
        {proofFile ? (
          <Button
            type="button"
            variant="ghost"
            className="h-11 px-3"
            disabled={isBusy}
            onClick={() => setProofFile(null)}
          >
            <XIcon className="size-4" aria-hidden="true" />
            Hapus foto
          </Button>
        ) : (
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            disabled={isBusy}
            onClick={() => fileInputRef.current?.click()}
          >
            <ImageIcon className="size-4" aria-hidden="true" />
            Pilih foto
          </Button>
        )}
      </div>

      {requiresCod ? (
        <>
          <FormField label="Metode COD" htmlFor="cod-method" required>
            <SimpleSelect
              id="cod-method"
              ariaLabel="Metode pelunasan COD"
              options={methodOptions}
              value={selectedMethodId}
              disabled={isBusy || methodOptions.length === 0}
              onValueChange={setPaymentMethodId}
            />
          </FormField>
          <FormField
            label="Nominal pelunasan"
            htmlFor="cod-amount"
            required
            helperText={`Tagihan COD ${formatCurrency(codAmount)}`}
          >
            <CurrencyInput
              id="cod-amount"
              value={amountInput}
              disabled={isBusy}
              onValueChange={setAmountInput}
            />
          </FormField>
        </>
      ) : (
        <p className="rounded-xl bg-income-soft px-3.5 py-3 text-sm font-medium text-income">
          Order sudah lunas. Tidak perlu tagih COD.
        </p>
      )}

      <FormField label="Catatan" htmlFor="complete-notes">
        <Textarea
          id="complete-notes"
          value={notes}
          maxLength={1000}
          disabled={isBusy}
          placeholder="Opsional"
          onChange={(event) => setNotes(event.target.value)}
        />
      </FormField>
    </form>
  )
}

/** Bottom sheet to upload proof photo and settle COD when completing a courier task. */
export function CompleteDeliverySheet({
  open,
  task,
  organizationId,
  onOpenChange,
}: CompleteDeliverySheetProps) {
  const titleId = useId()
  const descriptionId = useId()
  const formId = useId()
  const mounted = useIsClient()
  const [error, setError] = useState<string | null>(null)
  const [isBusy, setIsBusy] = useState(false)

  const title = task ? `Selesaikan ${task.orderNumber}` : 'Selesaikan tugas'
  const description = task
    ? `${task.taskType === 'pickup' ? 'Jemput' : 'Antar'} · ${task.customerName}`
    : undefined

  const footer = (
    <>
      <Button
        type="button"
        variant="outline"
        className="min-h-11 w-full sm:w-auto"
        disabled={isBusy}
        onClick={() => onOpenChange(false)}
      >
        Batal
      </Button>
      <Button
        type="submit"
        form={formId}
        className="min-h-11 w-full sm:w-auto"
        loading={isBusy}
        disabled={!task}
      >
        Konfirmasi selesai
      </Button>
    </>
  )

  const body: ReactNode =
    open && task ? (
      <CompleteDeliveryForm
        key={task.id}
        task={task}
        organizationId={organizationId}
        formId={formId}
        isBusy={isBusy}
        error={error}
        onError={setError}
        onBusyChange={setIsBusy}
        onCompleted={() => onOpenChange(false)}
      />
    ) : null

  const panel = (
    <>
      <div
        className="mx-auto mt-2 mb-1 h-1.5 w-9 rounded-full bg-border sm:hidden"
        aria-hidden="true"
      />
      <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border/60 px-5 pt-3 pb-3 sm:px-6 sm:pt-5">
        <div className="min-w-0 space-y-1">
          <h2 id={titleId} className="font-display text-lg leading-6 font-bold tracking-tight">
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
          className="h-11 min-w-11 shrink-0"
          aria-label="Tutup"
          disabled={isBusy}
          onClick={() => onOpenChange(false)}
        >
          Tutup
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-6">{body}</div>
      <div className="flex shrink-0 flex-col gap-2 border-t border-border/60 px-5 py-3 sm:flex-row sm:justify-end sm:px-6">
        {footer}
      </div>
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
          className="relative z-10 flex max-h-[88svh] w-full max-w-lg flex-col overflow-hidden rounded-t-[24px] border border-border bg-card text-card-foreground shadow-lg sm:rounded-[28px]"
        >
          {panel}
        </div>
      </div>
    )
  }

  return (
    <DialogPrimitive.Root
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          setError(null)
          setIsBusy(false)
        }
        onOpenChange(nextOpen)
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Backdrop className="fixed inset-0 z-50 bg-foreground/50 transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <DialogPrimitive.Viewport className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
          <DialogPrimitive.Popup
            aria-labelledby={titleId}
            aria-describedby={description ? descriptionId : undefined}
            className={cn(
              'relative flex max-h-[88svh] w-full max-w-lg flex-col overflow-hidden rounded-t-[24px] border border-border bg-card text-card-foreground shadow-lg transition-[opacity,transform] duration-240 ease-out outline-none data-ending-style:translate-y-4 data-ending-style:opacity-0 data-starting-style:translate-y-4 data-starting-style:opacity-0 sm:rounded-[28px] sm:data-ending-style:translate-y-0 sm:data-ending-style:scale-95 sm:data-starting-style:translate-y-0 sm:data-starting-style:scale-95',
            )}
          >
            {panel}
          </DialogPrimitive.Popup>
        </DialogPrimitive.Viewport>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

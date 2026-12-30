import type { DeliveryTaskDTO } from '@babehwash-laundry-beta/shared/contracts'
import { CameraIcon, ImageIcon, XIcon } from 'lucide-react'
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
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
import { FormDrawer } from '@/components/ui/drawer'
import { FormErrorAlert, FormField } from '@/components/ui/field'
import { SimpleSelect, type SelectOption } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useCompleteDeliveryTask, useUploadDeliveryProof } from '@/hooks/api/useDeliveries'
import { usePaymentMethodList } from '@/hooks/api/useMasterData'
import { formatCurrency, formatCurrencyInput, parseCurrencyInput } from '@/lib/format'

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

/** Bottom drawer to upload proof photo and settle COD when completing a courier task. */
export function CompleteDeliverySheet({
  open,
  task,
  organizationId,
  onOpenChange,
}: CompleteDeliverySheetProps) {
  const formId = useId()
  const [error, setError] = useState<string | null>(null)
  const [isBusy, setIsBusy] = useState(false)

  const title = task ? `Selesaikan ${task.orderNumber}` : 'Selesaikan tugas'
  const description = task
    ? `${task.taskType === 'pickup' ? 'Jemput' : 'Antar'} · ${task.customerName}`
    : undefined

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      setError(null)
      setIsBusy(false)
    }
    onOpenChange(nextOpen)
  }

  return (
    <FormDrawer
      open={open}
      onOpenChange={handleOpenChange}
      title={title}
      description={description}
      side="responsive"
      size="md"
      footer={
        <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            className="min-h-11 w-full sm:w-auto"
            disabled={isBusy}
            onClick={() => handleOpenChange(false)}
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
        </div>
      }
    >
      {open && task ? (
        <CompleteDeliveryForm
          key={task.id}
          task={task}
          organizationId={organizationId}
          formId={formId}
          isBusy={isBusy}
          error={error}
          onError={setError}
          onBusyChange={setIsBusy}
          onCompleted={() => handleOpenChange(false)}
        />
      ) : null}
    </FormDrawer>
  )
}

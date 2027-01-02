import { useState, type FormEvent } from 'react'
import { FormDrawer, FormDrawerFooter } from '@/components/ui/drawer'
import { FormErrorAlert, FormField } from '@/components/ui/field'
import { Textarea } from '@/components/ui/textarea'
import { useRequestOrderVoid } from '@/hooks/api/useOrders'

export type RequestVoidDialogProps = {
  open: boolean
  orderId: string
  orderNumber: string
  organizationId: string | null
  onOpenChange: (open: boolean) => void
}

/** Collects a void reason and submits a pending delete request. */
export function RequestVoidDialog({
  open,
  orderId,
  orderNumber,
  organizationId,
  onOpenChange,
}: RequestVoidDialogProps) {
  const requestVoid = useRequestOrderVoid()
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const resetKey = open ? orderId : null
  const [prevResetKey, setPrevResetKey] = useState<string | null>(resetKey)
  if (resetKey !== prevResetKey) {
    setPrevResetKey(resetKey)
    if (resetKey !== null) {
      setReason('')
      setError(null)
    }
  }

  async function submitVoidRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmed = reason.trim()
    if (trimmed.length < 3) {
      setError('Alasan minimal 3 karakter.')
      return
    }
    setError(null)
    try {
      await requestVoid.mutateAsync({
        params: { orderId, organizationId },
        body: { reason: trimmed },
      })
      onOpenChange(false)
    } catch {
      // Toast handled by the mutation hook.
    }
  }

  return (
    <FormDrawer
      open={open}
      onOpenChange={onOpenChange}
      title="Ajukan hapus transaksi"
      description={`Transaksi ${orderNumber} akan masuk antrean persetujuan owner/admin.`}
      footer={
        <FormDrawerFooter
          formId="request-void-form"
          submitLabel="Ajukan hapus"
          loading={requestVoid.isPending}
          onCancel={() => onOpenChange(false)}
        />
      }
    >
      <form
        id="request-void-form"
        className="flex flex-col gap-4"
        onSubmit={(e) => void submitVoidRequest(e)}
      >
        <FormErrorAlert message={error} />
        <FormField label="Alasan" htmlFor="void-reason" required error={error ?? undefined}>
          <Textarea
            id="void-reason"
            value={reason}
            rows={4}
            maxLength={500}
            placeholder="Contoh: salah input pelanggan atau double entry"
            disabled={requestVoid.isPending}
            onChange={(event) => setReason(event.target.value)}
          />
        </FormField>
      </form>
    </FormDrawer>
  )
}

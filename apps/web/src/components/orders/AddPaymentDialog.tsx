import { useMemo, useState, type FormEvent } from 'react'
import { FormDrawer, FormDrawerFooter } from '@/components/ui/drawer'
import { CurrencyInput } from '@/components/ui/currency-input'
import { FormErrorAlert, FormField } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { SimpleSelect, type SelectOption } from '@/components/ui/select'
import { useAddOrderPayment } from '@/hooks/api/useOrders'
import { usePaymentMethodList } from '@/hooks/api/useMasterData'
import { formatCurrency, formatCurrencyInput, parseCurrencyInput } from '@/lib/format'

export type AddPaymentDialogProps = {
  open: boolean
  orderId: string
  orderNumber: string
  remaining: number
  organizationId: string | null
  onOpenChange: (open: boolean) => void
}

/** Records a remaining payment installment against an order. */
export function AddPaymentDialog({
  open,
  orderId,
  orderNumber,
  remaining,
  organizationId,
  onOpenChange,
}: AddPaymentDialogProps) {
  const addPayment = useAddOrderPayment()
  const paymentMethodsQuery = usePaymentMethodList({
    organizationId,
    page: 1,
    pageSize: 100,
    enabled: open,
  })

  const methodOptions = useMemo<SelectOption[]>(() => {
    const items = paymentMethodsQuery.data?.items ?? []
    return items
      .filter((method) => method.isActive)
      .map((method) => ({ value: method.id, label: method.name }))
  }, [paymentMethodsQuery.data?.items])

  const defaultMethodId = methodOptions[0]?.value ?? ''
  const defaultAmount = remaining > 0 ? formatCurrencyInput(String(remaining)) : ''

  const [paymentMethodId, setPaymentMethodId] = useState(defaultMethodId)
  const [amountInput, setAmountInput] = useState(defaultAmount)
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const resetKey = open ? `${orderId}-${remaining}` : null
  const [prevResetKey, setPrevResetKey] = useState<string | null>(resetKey)
  if (resetKey !== prevResetKey) {
    setPrevResetKey(resetKey)
    if (resetKey !== null) {
      setPaymentMethodId(defaultMethodId)
      setAmountInput(defaultAmount)
      setNote('')
      setError(null)
    }
  }

  const selectedMethodId = paymentMethodId || defaultMethodId

  async function submitPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const amount = Number(parseCurrencyInput(amountInput))
    if (!selectedMethodId) {
      setError('Pilih metode pembayaran.')
      return
    }
    if (!Number.isFinite(amount) || amount < 1) {
      setError('Nominal pembayaran minimal Rp 1.')
      return
    }
    if (amount > remaining) {
      setError(`Nominal melebihi sisa ${formatCurrency(remaining)}.`)
      return
    }
    setError(null)
    try {
      await addPayment.mutateAsync({
        params: { orderId, organizationId },
        body: {
          paymentMethodId: selectedMethodId,
          amount,
          note: note.trim() || undefined,
        },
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
      title="Pelunasan sisa bayar"
      description={`Catat pembayaran untuk ${orderNumber}. Sisa ${formatCurrency(remaining)}.`}
      footer={
        <FormDrawerFooter
          formId="add-payment-form"
          submitLabel="Simpan pembayaran"
          loading={addPayment.isPending}
          onCancel={() => onOpenChange(false)}
        />
      }
    >
      <form
        id="add-payment-form"
        className="flex flex-col gap-4"
        onSubmit={(e) => void submitPayment(e)}
      >
        <FormErrorAlert message={error} />
        <FormField label="Metode" htmlFor="payment-method" required>
          <SimpleSelect
            id="payment-method"
            ariaLabel="Metode pembayaran"
            options={methodOptions}
            value={selectedMethodId}
            disabled={addPayment.isPending || methodOptions.length === 0}
            onValueChange={setPaymentMethodId}
          />
        </FormField>
        <FormField label="Nominal" htmlFor="payment-amount" required>
          <CurrencyInput
            id="payment-amount"
            value={amountInput}
            disabled={addPayment.isPending}
            onValueChange={setAmountInput}
          />
        </FormField>
        <FormField label="Catatan" htmlFor="payment-note">
          <Input
            id="payment-note"
            value={note}
            maxLength={500}
            disabled={addPayment.isPending}
            placeholder="Opsional"
            onChange={(event) => setNote(event.target.value)}
          />
        </FormField>
      </form>
    </FormDrawer>
  )
}

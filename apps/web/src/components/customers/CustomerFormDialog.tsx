import type { CustomerDTO } from '@babehwash-laundry-beta/shared/contracts'
import { useState, type FormEvent } from 'react'
import { FormDrawer, FormDrawerFooter } from '@/components/ui/drawer'
import { FormErrorAlert, FormField } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { PhoneInput } from '@/components/ui/phone-input'
import { Textarea } from '@/components/ui/textarea'
import { useCreateCustomer, useUpdateCustomer } from '@/hooks/api/useCustomers'

export type CustomerFormDialogProps = {
  open: boolean
  organizationId: string | null
  outletId?: string | null
  customer: CustomerDTO | null
  onOpenChange: (open: boolean) => void
}

function initialCustomerForm(customer: CustomerDTO | null) {
  return {
    fullName: customer?.fullName ?? '',
    whatsappNumber: customer?.whatsappNumber ?? '',
    address: customer?.address ?? '',
    notes: customer?.notes ?? '',
  }
}

/** Create or edit a customer directory entry. */
export function CustomerFormDialog({
  open,
  organizationId,
  outletId,
  customer,
  onOpenChange,
}: CustomerFormDialogProps) {
  const isEdit = customer !== null
  const createCustomer = useCreateCustomer()
  const updateCustomer = useUpdateCustomer()
  const isPending = createCustomer.isPending || updateCustomer.isPending

  const [form, setForm] = useState(() => initialCustomerForm(customer))
  const { fullName, whatsappNumber, address, notes } = form
  const setFullName = (value: string) => setForm((prev) => ({ ...prev, fullName: value }))
  const setWhatsappNumber = (value: string) =>
    setForm((prev) => ({ ...prev, whatsappNumber: value }))
  const setAddress = (value: string) => setForm((prev) => ({ ...prev, address: value }))
  const setNotes = (value: string) => setForm((prev) => ({ ...prev, notes: value }))
  const [error, setError] = useState<string | null>(null)
  const resetKey = open ? (customer?.id ?? 'new') : null
  const [prevResetKey, setPrevResetKey] = useState<string | null>(resetKey)
  if (resetKey !== prevResetKey) {
    setPrevResetKey(resetKey)
    if (resetKey !== null) {
      setForm(initialCustomerForm(customer))
      setError(null)
    }
  }

  async function submitCustomerForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = fullName.trim()
    const whatsapp = whatsappNumber.trim()
    if (!name) {
      setError('Nama lengkap wajib diisi.')
      return
    }
    if (!whatsapp) {
      setError('Nomor WhatsApp wajib diisi.')
      return
    }
    if (whatsapp.length < 8) {
      setError('Nomor WhatsApp minimal 8 digit.')
      return
    }
    if (!/^[0-9+]+$/.test(whatsapp)) {
      setError('Nomor WhatsApp hanya boleh angka dan +.')
      return
    }
    setError(null)

    try {
      if (isEdit && customer) {
        await updateCustomer.mutateAsync({
          params: { customerId: customer.id, organizationId },
          body: {
            fullName: name,
            whatsappNumber: whatsapp,
            address: address.trim() || null,
            notes: notes.trim() || null,
          },
        })
      } else {
        await createCustomer.mutateAsync({
          params: { organizationId },
          body: {
            outletId: outletId ?? undefined,
            fullName: name,
            whatsappNumber: whatsapp,
            address: address.trim() || undefined,
            notes: notes.trim() || undefined,
          },
        })
      }
      onOpenChange(false)
    } catch {
      // Toast handled by the mutation hook.
    }
  }

  return (
    <FormDrawer
      open={open}
      onOpenChange={onOpenChange}
      title={isEdit ? 'Edit pelanggan' : 'Tambah pelanggan'}
      footer={
        <FormDrawerFooter
          formId="customer-form"
          submitLabel="Simpan"
          loading={isPending}
          onCancel={() => onOpenChange(false)}
        />
      }
    >
      <form
        id="customer-form"
        className="flex flex-col gap-4"
        onSubmit={(e) => void submitCustomerForm(e)}
      >
        <FormErrorAlert message={error} />
        <FormField label="Nama lengkap" htmlFor="customer-full-name" required>
          <Input
            id="customer-full-name"
            value={fullName}
            disabled={isPending}
            autoComplete="name"
            onChange={(event) => setFullName(event.target.value)}
          />
        </FormField>
        <FormField label="WhatsApp" htmlFor="customer-whatsapp" required>
          <PhoneInput
            id="customer-whatsapp"
            value={whatsappNumber}
            disabled={isPending}
            placeholder="81234567890"
            onValueChange={setWhatsappNumber}
          />
        </FormField>
        <FormField label="Alamat" htmlFor="customer-address">
          <Textarea
            id="customer-address"
            value={address}
            rows={3}
            disabled={isPending}
            onChange={(event) => setAddress(event.target.value)}
          />
        </FormField>
        <FormField label="Catatan" htmlFor="customer-notes">
          <Textarea
            id="customer-notes"
            value={notes}
            rows={3}
            disabled={isPending}
            onChange={(event) => setNotes(event.target.value)}
          />
        </FormField>
      </form>
    </FormDrawer>
  )
}

import type { CustomerDTO } from '@babehwash-laundry-beta/shared/contracts'
import { PlusIcon, UserRoundIcon } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { PosBottomSheet } from '@/components/pos/PosBottomSheet'
import { Button } from '@/components/ui/button'
import { FormErrorAlert, FormField } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { PhoneInput } from '@/components/ui/phone-input'
import { SearchInput } from '@/components/ui/search-input'
import { SimpleSelect } from '@/components/ui/select'
import { EmptyState, ErrorState, TableSkeleton } from '@/components/ui/states'
import { Textarea } from '@/components/ui/textarea'
import { useCreateCustomer, useCustomerList } from '@/hooks/api/useCustomers'
import { cn } from '@/lib/utils'

const GENDER_OPTIONS = [
  { value: '', label: 'Tidak diisi' },
  { value: 'Laki-laki', label: 'Laki-laki' },
  { value: 'Perempuan', label: 'Perempuan' },
] as const

const RELIGION_OPTIONS = [
  { value: '', label: 'Tidak diisi' },
  { value: 'Islam', label: 'Islam' },
  { value: 'Kristen', label: 'Kristen' },
  { value: 'Katolik', label: 'Katolik' },
  { value: 'Hindu', label: 'Hindu' },
  { value: 'Buddha', label: 'Buddha' },
  { value: 'Konghucu', label: 'Konghucu' },
  { value: 'Lainnya', label: 'Lainnya' },
] as const

type QuickCustomerForm = {
  fullName: string
  whatsappNumber: string
  gender: string
  address: string
  greeting: string
  birthDate: string
  institution: string
  email: string
  religion: string
}

const EMPTY_FORM: QuickCustomerForm = {
  fullName: '',
  whatsappNumber: '',
  gender: '',
  address: '',
  greeting: '',
  birthDate: '',
  institution: '',
  email: '',
  religion: '',
}

function buildCustomerNotes(form: QuickCustomerForm): string | undefined {
  const parts: string[] = []
  if (form.greeting.trim()) parts.push(`Sapaan: ${form.greeting.trim()}`)
  if (form.gender.trim()) parts.push(`Jenis kelamin: ${form.gender.trim()}`)
  if (form.birthDate.trim()) parts.push(`Tanggal lahir: ${form.birthDate.trim()}`)
  if (form.institution.trim()) parts.push(`Instansi: ${form.institution.trim()}`)
  if (form.email.trim()) parts.push(`Email: ${form.email.trim()}`)
  if (form.religion.trim()) parts.push(`Agama: ${form.religion.trim()}`)
  return parts.length > 0 ? parts.join('\n') : undefined
}

export type CustomerSelectorStepProps = {
  outletId: string | null
  selected: CustomerDTO | null
  onSelect: (customer: CustomerDTO) => void
  onContinue: () => void
  className?: string
}

/** Step 1: search existing customers or register a quick walk-in customer. */
export function CustomerSelectorStep({
  outletId,
  selected,
  onSelect,
  onContinue,
  className,
}: CustomerSelectorStepProps) {
  const formId = useId()
  const [searchInput, setSearchInput] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [sheetOpen, setSheetOpen] = useState(false)
  const [form, setForm] = useState<QuickCustomerForm>(EMPTY_FORM)
  const [formError, setFormError] = useState<string | null>(null)

  const createCustomer = useCreateCustomer()

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(searchInput.trim()), 250)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  const customersQuery = useCustomerList({
    page: 1,
    pageSize: 20,
    search: debouncedSearch || undefined,
    enabled: Boolean(outletId || true),
  })

  const customers = customersQuery.data?.items ?? []

  function updateForm<K extends keyof QuickCustomerForm>(key: K, value: QuickCustomerForm[K]) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  async function createQuickCustomer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)

    const fullName = form.fullName.trim()
    const whatsappNumber = form.whatsappNumber.trim()
    if (!fullName) {
      setFormError('Nama lengkap wajib diisi.')
      return
    }
    if (!whatsappNumber) {
      setFormError('Nomor WhatsApp wajib diisi.')
      return
    }

    try {
      const customer = await createCustomer.mutateAsync({
        body: {
          outletId: outletId ?? undefined,
          fullName,
          whatsappNumber,
          address: form.address.trim() || undefined,
          notes: buildCustomerNotes(form),
        },
      })
      onSelect(customer)
      setSheetOpen(false)
      setForm(EMPTY_FORM)
    } catch {
      setFormError('Gagal mendaftarkan pelanggan. Periksa nomor WA dan coba lagi.')
    }
  }

  return (
    <div className={cn('flex flex-col gap-4', className)}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <SearchInput
          value={searchInput}
          placeholder="Cari nama atau nomor WA"
          aria-label="Cari pelanggan"
          className="h-11 text-base sm:text-sm"
          onChange={(event) => setSearchInput(event.target.value)}
        />
        <Button
          type="button"
          variant="secondary"
          className="h-11 shrink-0 sm:min-w-44"
          onClick={() => {
            setFormError(null)
            setSheetOpen(true)
          }}
        >
          <PlusIcon className="size-4" aria-hidden="true" />
          Pelanggan baru
        </Button>
      </div>

      {selected ? (
        <div className="rounded-2xl border border-primary/30 bg-primary/5 px-4 py-3">
          <p className="text-sm text-muted-foreground">Pelanggan dipilih</p>
          <p className="mt-0.5 font-medium text-foreground">{selected.fullName}</p>
          <p className="text-sm text-muted-foreground tabular-nums">{selected.whatsappNumber}</p>
        </div>
      ) : null}

      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        {customersQuery.isLoading ? (
          <TableSkeleton rows={5} className="px-3" />
        ) : customersQuery.isError ? (
          <div className="p-4">
            <ErrorState
              description="Daftar pelanggan tidak bisa dimuat."
              onRetry={() => void customersQuery.refetch()}
            />
          </div>
        ) : customers.length === 0 ? (
          <div className="p-4">
            <EmptyState
              icon={UserRoundIcon}
              title="Pelanggan tidak ditemukan"
              description="Coba kata kunci lain atau daftarkan pelanggan baru."
              action={
                <Button type="button" className="h-11" onClick={() => setSheetOpen(true)}>
                  Daftar pelanggan
                </Button>
              }
            />
          </div>
        ) : (
          <ul
            className="divide-y divide-border"
            role="listbox"
            aria-label="Hasil pencarian pelanggan"
          >
            {customers.map((customer) => {
              const isActive = selected?.id === customer.id
              return (
                <li key={customer.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={isActive}
                    className={cn(
                      'flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/50 active:scale-[0.99]',
                      isActive && 'bg-primary/8',
                    )}
                    onClick={() => onSelect(customer)}
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-foreground">{customer.fullName}</p>
                      <p className="truncate text-sm text-muted-foreground tabular-nums">
                        {customer.whatsappNumber}
                      </p>
                    </div>
                    {isActive ? (
                      <span className="shrink-0 rounded-full bg-primary/15 px-2.5 py-1 text-sm font-medium text-primary">
                        Dipilih
                      </span>
                    ) : null}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <div className="sticky bottom-0 z-10 -mx-1 border-t border-border/60 bg-background/95 px-1 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur">
        <Button type="button" className="h-11 w-full" disabled={!selected} onClick={onContinue}>
          Lanjut pilih layanan
        </Button>
      </div>

      <PosBottomSheet
        open={sheetOpen}
        title="Daftar pelanggan cepat"
        description="Isi data wajib. Field lain opsional."
        onOpenChange={setSheetOpen}
        footer={
          <Button
            type="submit"
            form={formId}
            className="h-11 w-full sm:w-auto"
            loading={createCustomer.isPending}
          >
            Simpan & pilih
          </Button>
        }
      >
        <form
          id={formId}
          className="space-y-3"
          onSubmit={(event) => void createQuickCustomer(event)}
        >
          <FormErrorAlert message={formError} />
          <FormField label="Nama lengkap" required>
            <Input
              value={form.fullName}
              autoComplete="name"
              className="h-11 text-base sm:text-sm"
              onChange={(event) => updateForm('fullName', event.target.value)}
            />
          </FormField>
          <FormField label="No WA" required helperText="Contoh: 81234567890">
            <PhoneInput
              value={form.whatsappNumber}
              placeholder="81234567890"
              className="text-base sm:text-sm"
              onValueChange={(value) => updateForm('whatsappNumber', value)}
            />
          </FormField>
          <FormField label="Jenis kelamin">
            <SimpleSelect
              options={[...GENDER_OPTIONS]}
              value={form.gender}
              placeholder="Pilih"
              ariaLabel="Jenis kelamin"
              triggerClassName="h-11"
              onValueChange={(value) => updateForm('gender', value)}
            />
          </FormField>
          <FormField label="Alamat">
            <Textarea
              value={form.address}
              rows={2}
              className="min-h-20 text-base sm:text-sm"
              onChange={(event) => updateForm('address', event.target.value)}
            />
          </FormField>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Sapaan">
              <Input
                value={form.greeting}
                placeholder="Bapak / Ibu / Kak"
                className="h-11 text-base sm:text-sm"
                onChange={(event) => updateForm('greeting', event.target.value)}
              />
            </FormField>
            <FormField label="Tanggal lahir" helperText="DD-MM">
              <Input
                value={form.birthDate}
                placeholder="17-08"
                inputMode="numeric"
                className="h-11 text-base tabular-nums sm:text-sm"
                onChange={(event) => updateForm('birthDate', event.target.value)}
              />
            </FormField>
            <FormField label="Instansi">
              <Input
                value={form.institution}
                className="h-11 text-base sm:text-sm"
                onChange={(event) => updateForm('institution', event.target.value)}
              />
            </FormField>
            <FormField label="Email">
              <Input
                type="email"
                value={form.email}
                autoComplete="email"
                className="h-11 text-base sm:text-sm"
                onChange={(event) => updateForm('email', event.target.value)}
              />
            </FormField>
          </div>
          <FormField label="Agama">
            <SimpleSelect
              options={[...RELIGION_OPTIONS]}
              value={form.religion}
              placeholder="Pilih"
              ariaLabel="Agama"
              triggerClassName="h-11"
              onValueChange={(value) => updateForm('religion', value)}
            />
          </FormField>
        </form>
      </PosBottomSheet>
    </div>
  )
}

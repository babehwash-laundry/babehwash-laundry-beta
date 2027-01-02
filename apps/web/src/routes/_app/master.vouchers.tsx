import {
  VOUCHER_TYPE_LIST,
  type VoucherDTO,
  type VoucherTypeDTO,
} from '@babehwash-laundry-beta/shared/contracts'
import { createFileRoute } from '@tanstack/react-router'
import { PlusIcon, SearchIcon, TicketIcon } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { RequireRole } from '@/components/auth/access'
import { ActiveStatusField, ActiveStatusToggle } from '@/components/master/active-status'
import { VOUCHER_TYPE_LABEL } from '@/components/master/labels'
import { MasterNav } from '@/components/master/master-nav'
import { PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ConfirmDeleteDialog } from '@/components/ui/dialog'
import { FormDrawer, FormDrawerFooter } from '@/components/ui/drawer'
import { CurrencyInput } from '@/components/ui/currency-input'
import { FormErrorAlert, FormField } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { DEFAULT_PAGE_SIZE } from '@/components/ui/pagination'
import { ResponsiveDataList } from '@/components/ui/responsive-data-list'
import { RowActionButtons } from '@/components/ui/row-actions'
import { SearchInput } from '@/components/ui/search-input'
import { SimpleSelect, type SelectOption } from '@/components/ui/select'
import { EmptyState, ErrorState, ResponsiveListSkeleton } from '@/components/ui/states'
import { TableCell, TableHead, TableRow } from '@/components/ui/table'
import { TruncatedText } from '@/components/ui/tooltip'
import {
  useCreateVoucher,
  useDeleteVoucher,
  useUpdateVoucher,
  useVoucherList,
} from '@/hooks/api/useMasterData'
import { formatCurrency, formatShortDate, parseCurrencyInput } from '@/lib/format'
import { useAppProfile } from '@/lib/use-app-profile'
import { ApiClientRequestError } from '@/services/http'

export const Route = createFileRoute('/_app/master/vouchers')({
  head: () => ({ meta: [{ title: 'Voucher · Babehwash Laundry' }] }),
  component: MasterVouchersPage,
})

const VOUCHER_TYPE_OPTIONS: readonly SelectOption<VoucherTypeDTO>[] = VOUCHER_TYPE_LIST.map(
  (type) => ({ value: type, label: VOUCHER_TYPE_LABEL[type] }),
)

function formatVoucherValue(voucher: VoucherDTO): string {
  if (voucher.voucherType === 'percent') return `${voucher.value}%`
  return formatCurrency(voucher.value)
}

function MasterVouchersPage() {
  const { role, me } = useAppProfile()
  const organizationId = me.activeOrganizationId
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [editing, setEditing] = useState<VoucherDTO | null>(null)
  const [removing, setRemoving] = useState<VoucherDTO | null>(null)
  const [togglingId, setTogglingId] = useState<string | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim())
      setPage(1)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  const listQuery = useVoucherList({
    organizationId,
    page,
    pageSize,
    search: search || undefined,
  })
  const deleteVoucher = useDeleteVoucher()
  const updateVoucher = useUpdateVoucher()

  async function toggleActive(item: VoucherDTO, isActive: boolean) {
    setTogglingId(item.id)
    try {
      await updateVoucher.mutateAsync({
        params: { voucherId: item.id, organizationId },
        body: { isActive },
      })
    } catch {
      // Error toast is handled by useUpdateVoucher.
    } finally {
      setTogglingId((current) => (current === item.id ? null : current))
    }
  }
  const items = listQuery.data?.items ?? []
  const total = listQuery.data?.total ?? 0

  let content
  if (listQuery.isPending) {
    content = <ResponsiveListSkeleton rows={5} columns={5} ariaLabel="Memuat daftar voucher" />
  } else if (listQuery.isError) {
    content = (
      <ErrorState
        description={
          listQuery.error instanceof Error
            ? listQuery.error.message
            : 'Daftar voucher gagal dimuat.'
        }
        onRetry={() => void listQuery.refetch()}
      />
    )
  } else if (items.length === 0) {
    content = (
      <EmptyState
        icon={search ? SearchIcon : TicketIcon}
        title={search ? 'Tidak ada voucher yang cocok' : 'Belum ada voucher'}
        description={search ? 'Ubah kata kunci pencarian.' : 'Tambahkan kupon diskon untuk POS.'}
      />
    )
  } else {
    content = (
      <ResponsiveDataList
        items={items}
        getKey={(item) => item.id}
        desktopTableHeader={
          <TableRow>
            <TableHead>Voucher</TableHead>
            <TableHead>Nilai</TableHead>
            <TableHead>Masa berlaku</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Aksi</TableHead>
          </TableRow>
        }
        renderDesktopRow={(item) => (
          <TableRow>
            <TableCell>
              <TruncatedText as="div" text={item.name} className="font-medium" />
              <p className="font-mono text-sm text-muted-foreground tabular-nums">{item.code}</p>
            </TableCell>
            <TableCell className="tabular-nums">{formatVoucherValue(item)}</TableCell>
            <TableCell className="text-sm text-muted-foreground">
              {item.validFrom || item.validTo
                ? `${item.validFrom ? formatShortDate(item.validFrom) : '—'} – ${item.validTo ? formatShortDate(item.validTo) : '—'}`
                : 'Tanpa batas'}
            </TableCell>
            <TableCell>
              <ActiveStatusToggle
                active={item.isActive}
                pending={togglingId === item.id}
                ariaLabel={`Ubah status aktif ${item.name}`}
                onCheckedChange={(checked) => void toggleActive(item, checked)}
              />
            </TableCell>
            <TableCell className="text-right">
              <RowActionButtons
                itemName={item.name}
                onEdit={() => setEditing(item)}
                onDelete={() => setRemoving(item)}
              />
            </TableCell>
          </TableRow>
        )}
        renderMobileCard={(item) => (
          <Card className="p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <TruncatedText as="div" text={item.name} className="font-semibold" />
                <p className="mt-1 text-sm tabular-nums">{formatVoucherValue(item)}</p>
              </div>
              <ActiveStatusToggle
                active={item.isActive}
                pending={togglingId === item.id}
                ariaLabel={`Ubah status aktif ${item.name}`}
                onCheckedChange={(checked) => void toggleActive(item, checked)}
              />
            </div>
            <div className="mt-3 flex justify-end">
              <RowActionButtons
                size="mobile"
                itemName={item.name}
                onEdit={() => setEditing(item)}
                onDelete={() => setRemoving(item)}
              />
            </div>
          </Card>
        )}
        pagination={{
          page,
          pageSize,
          total,
          itemLabel: 'voucher',
          ariaLabel: 'Paginasi voucher',
          onPageChange: setPage,
          onPageSizeChange: (next) => {
            setPageSize(next)
            setPage(1)
          },
        }}
      />
    )
  }

  return (
    <RequireRole role={role} action="master.manage">
      <div className="mx-auto flex w-full max-w-6xl min-w-0 flex-col gap-6 *:min-w-0">
        <PageHeader title="Voucher" description="Kupon diskon persen atau nominal tetap.">
          <Button type="button" disabled={!organizationId} onClick={() => setIsCreateOpen(true)}>
            <PlusIcon className="size-4" aria-hidden="true" />
            Tambah voucher
          </Button>
        </PageHeader>
        <MasterNav />
        <SearchInput
          value={searchInput}
          placeholder="Cari nama atau kode voucher"
          aria-label="Cari voucher"
          onChange={(event) => setSearchInput(event.target.value)}
        />
        {content}
      </div>

      <VoucherFormDialog
        open={isCreateOpen}
        mode="create"
        organizationId={organizationId}
        onOpenChange={setIsCreateOpen}
      />
      <VoucherFormDialog
        open={editing !== null}
        mode="edit"
        organizationId={organizationId}
        voucher={editing}
        onOpenChange={(open) => {
          if (!open) setEditing(null)
        }}
      />
      <ConfirmDeleteDialog
        open={removing !== null}
        loading={deleteVoucher.isPending}
        title="Hapus voucher?"
        itemName={removing?.name ?? 'Voucher'}
        impactText="akan dihapus dari daftar master."
        confirmLabel="Hapus voucher"
        onOpenChange={(open) => {
          if (!open && !deleteVoucher.isPending) setRemoving(null)
        }}
        onConfirm={async () => {
          if (!removing) return
          await deleteVoucher.mutateAsync({ voucherId: removing.id, organizationId })
          setRemoving(null)
        }}
      />
    </RequireRole>
  )
}

function toDateInputValue(value: string | null | undefined): string {
  if (!value) return ''
  return value.slice(0, 10)
}

type VoucherFormState = {
  code: string
  name: string
  voucherType: VoucherTypeDTO
  value: string
  minOrderAmount: string
  maxDiscountAmount: string
  validFrom: string
  validTo: string
  isActive: boolean
}

function createInitialVoucherForm(voucher: VoucherDTO | null): VoucherFormState {
  return {
    code: voucher?.code ?? '',
    name: voucher?.name ?? '',
    voucherType: voucher?.voucherType ?? 'percent',
    value: String(voucher?.value ?? 0),
    minOrderAmount: voucher?.minOrderAmount != null ? String(voucher.minOrderAmount) : '',
    maxDiscountAmount: voucher?.maxDiscountAmount != null ? String(voucher.maxDiscountAmount) : '',
    validFrom: toDateInputValue(voucher?.validFrom),
    validTo: toDateInputValue(voucher?.validTo),
    isActive: voucher?.isActive ?? true,
  }
}

function buildVoucherPayload(form: VoucherFormState) {
  if (!form.code.trim() || !form.name.trim()) {
    return { error: 'Kode dan nama wajib diisi' as const }
  }
  const parsedValue =
    form.voucherType === 'percent'
      ? Number(form.value.replace(',', '.'))
      : Number(parseCurrencyInput(form.value) || '0')
  if (!Number.isFinite(parsedValue) || parsedValue < 0) {
    return { error: 'Nilai voucher tidak valid' as const }
  }
  if (form.voucherType === 'percent' && parsedValue > 100) {
    return { error: 'Persen maksimal 100' as const }
  }

  return {
    body: {
      code: form.code.trim().toUpperCase(),
      name: form.name.trim(),
      voucherType: form.voucherType,
      value: Math.round(parsedValue),
      minOrderAmount: form.minOrderAmount.trim()
        ? Number(parseCurrencyInput(form.minOrderAmount) || '0')
        : null,
      maxDiscountAmount: form.maxDiscountAmount.trim()
        ? Number(parseCurrencyInput(form.maxDiscountAmount) || '0')
        : null,
      validFrom: form.validFrom || null,
      validTo: form.validTo || null,
      isActive: form.isActive,
    },
  }
}

function VoucherFormDialog({
  open,
  mode,
  organizationId,
  voucher = null,
  onOpenChange,
}: {
  open: boolean
  mode: 'create' | 'edit'
  organizationId: string | null
  voucher?: VoucherDTO | null
  onOpenChange: (open: boolean) => void
}) {
  const createVoucher = useCreateVoucher()
  const updateVoucher = useUpdateVoucher()
  const [form, setForm] = useState<VoucherFormState>(() => createInitialVoucherForm(voucher))
  const [error, setError] = useState<string | null>(null)
  const resetKey = open ? (mode === 'create' ? 'create' : (voucher?.id ?? 'edit')) : null
  const [prevResetKey, setPrevResetKey] = useState<string | null>(resetKey)
  if (resetKey !== prevResetKey) {
    setPrevResetKey(resetKey)
    if (resetKey !== null) {
      setForm(createInitialVoucherForm(voucher))
      setError(null)
    }
  }
  const isPending = createVoucher.isPending || updateVoucher.isPending

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const result = buildVoucherPayload(form)
    if ('error' in result) {
      setError(result.error ?? null)
      return
    }

    try {
      setError(null)
      if (mode === 'create') {
        await createVoucher.mutateAsync({ params: { organizationId }, body: result.body })
      } else if (voucher) {
        await updateVoucher.mutateAsync({
          params: { voucherId: voucher.id, organizationId },
          body: result.body,
        })
      }
      onOpenChange(false)
    } catch (err) {
      setError(err instanceof ApiClientRequestError ? err.message : 'Gagal menyimpan voucher')
    }
  }

  return (
    <FormDrawer
      open={open}
      title={mode === 'create' ? 'Tambah voucher' : `Edit ${voucher?.name ?? 'voucher'}`}
      size="lg"
      footer={
        <FormDrawerFooter
          formId="voucher-form"
          submitLabel="Simpan"
          loading={isPending}
          onCancel={() => onOpenChange(false)}
        />
      }
      onOpenChange={onOpenChange}
    >
      <form
        id="voucher-form"
        className="flex flex-col gap-4"
        onSubmit={(event) => void submit(event)}
      >
        <FormErrorAlert message={error} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label="Kode" htmlFor="voucher-code" required>
            <Input
              id="voucher-code"
              value={form.code}
              disabled={isPending}
              className="font-mono uppercase"
              onChange={(e) => setForm((prev) => ({ ...prev, code: e.target.value }))}
            />
          </FormField>
          <FormField label="Nama" htmlFor="voucher-name" required>
            <Input
              id="voucher-name"
              value={form.name}
              disabled={isPending}
              onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
            />
          </FormField>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label="Tipe" htmlFor="voucher-type" required>
            <SimpleSelect
              id="voucher-type"
              ariaLabel="Tipe voucher"
              options={VOUCHER_TYPE_OPTIONS}
              value={form.voucherType}
              disabled={isPending}
              onValueChange={(voucherType) => setForm((prev) => ({ ...prev, voucherType }))}
            />
          </FormField>
          <FormField
            label={form.voucherType === 'percent' ? 'Nilai (%)' : 'Nilai (Rp)'}
            htmlFor="voucher-value"
            required
          >
            {form.voucherType === 'percent' ? (
              <Input
                id="voucher-value"
                inputMode="decimal"
                value={form.value}
                disabled={isPending}
                className="tabular-nums"
                onChange={(e) => setForm((prev) => ({ ...prev, value: e.target.value }))}
              />
            ) : (
              <CurrencyInput
                id="voucher-value"
                value={form.value}
                disabled={isPending}
                onValueChange={(value) => setForm((prev) => ({ ...prev, value }))}
              />
            )}
          </FormField>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label="Min. order" htmlFor="voucher-min">
            <CurrencyInput
              id="voucher-min"
              value={form.minOrderAmount}
              disabled={isPending}
              onValueChange={(minOrderAmount) => setForm((prev) => ({ ...prev, minOrderAmount }))}
            />
          </FormField>
          <FormField label="Maks. diskon" htmlFor="voucher-max">
            <CurrencyInput
              id="voucher-max"
              value={form.maxDiscountAmount}
              disabled={isPending}
              onValueChange={(maxDiscountAmount) =>
                setForm((prev) => ({ ...prev, maxDiscountAmount }))
              }
            />
          </FormField>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label="Berlaku dari" htmlFor="voucher-from">
            <Input
              id="voucher-from"
              type="date"
              value={form.validFrom}
              disabled={isPending}
              onChange={(e) => setForm((prev) => ({ ...prev, validFrom: e.target.value }))}
            />
          </FormField>
          <FormField label="Berlaku sampai" htmlFor="voucher-to">
            <Input
              id="voucher-to"
              type="date"
              value={form.validTo}
              disabled={isPending}
              onChange={(e) => setForm((prev) => ({ ...prev, validTo: e.target.value }))}
            />
          </FormField>
        </div>
        <ActiveStatusField
          label="Voucher aktif"
          description="Izinkan voucher ini dipakai pada transaksi baru."
          checked={form.isActive}
          disabled={isPending}
          onCheckedChange={(isActive) => setForm((prev) => ({ ...prev, isActive }))}
        />
      </form>
    </FormDrawer>
  )
}

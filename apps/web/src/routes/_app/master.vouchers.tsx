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
        key={isCreateOpen ? 'create-open' : 'create-closed'}
        open={isCreateOpen}
        mode="create"
        organizationId={organizationId}
        onOpenChange={setIsCreateOpen}
      />
      <VoucherFormDialog
        key={editing?.id ?? 'edit-closed'}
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
        title="Hapus voucher"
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
  const [code, setCode] = useState(voucher?.code ?? '')
  const [name, setName] = useState(voucher?.name ?? '')
  const [voucherType, setVoucherType] = useState<VoucherTypeDTO>(voucher?.voucherType ?? 'percent')
  const [value, setValue] = useState(String(voucher?.value ?? 0))
  const [minOrderAmount, setMinOrderAmount] = useState(
    voucher?.minOrderAmount != null ? String(voucher.minOrderAmount) : '',
  )
  const [maxDiscountAmount, setMaxDiscountAmount] = useState(
    voucher?.maxDiscountAmount != null ? String(voucher.maxDiscountAmount) : '',
  )
  const [validFrom, setValidFrom] = useState(toDateInputValue(voucher?.validFrom))
  const [validTo, setValidTo] = useState(toDateInputValue(voucher?.validTo))
  const [isActive, setIsActive] = useState(voucher?.isActive ?? true)
  const [error, setError] = useState<string | null>(null)
  const isPending = createVoucher.isPending || updateVoucher.isPending

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!code.trim() || !name.trim()) {
      setError('Kode dan nama wajib diisi')
      return
    }
    const parsedValue =
      voucherType === 'percent'
        ? Number(value.replace(',', '.'))
        : Number(parseCurrencyInput(value) || '0')
    if (!Number.isFinite(parsedValue) || parsedValue < 0) {
      setError('Nilai voucher tidak valid')
      return
    }
    if (voucherType === 'percent' && parsedValue > 100) {
      setError('Persen maksimal 100')
      return
    }

    const body = {
      code: code.trim().toUpperCase(),
      name: name.trim(),
      voucherType,
      value: Math.round(parsedValue),
      minOrderAmount: minOrderAmount.trim()
        ? Number(parseCurrencyInput(minOrderAmount) || '0')
        : null,
      maxDiscountAmount: maxDiscountAmount.trim()
        ? Number(parseCurrencyInput(maxDiscountAmount) || '0')
        : null,
      validFrom: validFrom || null,
      validTo: validTo || null,
      isActive,
    }

    try {
      setError(null)
      if (mode === 'create') {
        await createVoucher.mutateAsync({ params: { organizationId }, body })
      } else if (voucher) {
        await updateVoucher.mutateAsync({
          params: { voucherId: voucher.id, organizationId },
          body,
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
              value={code}
              disabled={isPending}
              className="font-mono uppercase"
              onChange={(e) => setCode(e.target.value)}
            />
          </FormField>
          <FormField label="Nama" htmlFor="voucher-name" required>
            <Input
              id="voucher-name"
              value={name}
              disabled={isPending}
              onChange={(e) => setName(e.target.value)}
            />
          </FormField>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label="Tipe" htmlFor="voucher-type" required>
            <SimpleSelect
              id="voucher-type"
              ariaLabel="Tipe voucher"
              options={VOUCHER_TYPE_OPTIONS}
              value={voucherType}
              disabled={isPending}
              onValueChange={setVoucherType}
            />
          </FormField>
          <FormField
            label={voucherType === 'percent' ? 'Nilai (%)' : 'Nilai (Rp)'}
            htmlFor="voucher-value"
            required
          >
            {voucherType === 'percent' ? (
              <Input
                id="voucher-value"
                inputMode="decimal"
                value={value}
                disabled={isPending}
                className="tabular-nums"
                onChange={(e) => setValue(e.target.value)}
              />
            ) : (
              <CurrencyInput
                id="voucher-value"
                value={value}
                disabled={isPending}
                onValueChange={setValue}
              />
            )}
          </FormField>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label="Min. order" htmlFor="voucher-min">
            <CurrencyInput
              id="voucher-min"
              value={minOrderAmount}
              disabled={isPending}
              onValueChange={setMinOrderAmount}
            />
          </FormField>
          <FormField label="Maks. diskon" htmlFor="voucher-max">
            <CurrencyInput
              id="voucher-max"
              value={maxDiscountAmount}
              disabled={isPending}
              onValueChange={setMaxDiscountAmount}
            />
          </FormField>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label="Berlaku dari" htmlFor="voucher-from">
            <Input
              id="voucher-from"
              type="date"
              value={validFrom}
              disabled={isPending}
              onChange={(e) => setValidFrom(e.target.value)}
            />
          </FormField>
          <FormField label="Berlaku sampai" htmlFor="voucher-to">
            <Input
              id="voucher-to"
              type="date"
              value={validTo}
              disabled={isPending}
              onChange={(e) => setValidTo(e.target.value)}
            />
          </FormField>
        </div>
        <ActiveStatusField
          label="Voucher aktif"
          description="Izinkan voucher ini dipakai pada transaksi baru."
          checked={isActive}
          disabled={isPending}
          onCheckedChange={setIsActive}
        />
      </form>
    </FormDrawer>
  )
}

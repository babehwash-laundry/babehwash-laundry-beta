import type {
  InventoryItemDTO,
  InventoryMovementDTO,
} from '@babehwash-laundry-beta/shared/contracts'
import { createFileRoute } from '@tanstack/react-router'
import { HistoryIcon, PackageIcon, PlusIcon, SearchIcon } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { RequireRole } from '@/components/auth/access'
import { ActiveStatusField, ActiveStatusToggle } from '@/components/master/active-status'
import { INVENTORY_MOVEMENT_LABEL } from '@/components/master/labels'
import { MasterNav } from '@/components/master/master-nav'
import { PageHeader } from '@/components/layout/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ConfirmDeleteDialog, Dialog } from '@/components/ui/dialog'
import { FormDrawer, FormDrawerFooter } from '@/components/ui/drawer'
import { FormErrorAlert, FormField } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { DEFAULT_PAGE_SIZE } from '@/components/ui/pagination'
import { ResponsiveDataList } from '@/components/ui/responsive-data-list'
import { RowActionButtons } from '@/components/ui/row-actions'
import { SearchInput } from '@/components/ui/search-input'
import { SimpleSelect, type SelectOption } from '@/components/ui/select'
import { EmptyState, ErrorState, ResponsiveListSkeleton } from '@/components/ui/states'
import { TableCell, TableHead, TableRow } from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { TruncatedText } from '@/components/ui/tooltip'
import {
  useApplyInventoryAdjustment,
  useCreateInventoryItem,
  useDeleteInventoryItem,
  useInventoryItemList,
  useInventoryMovementList,
  useUpdateInventoryItem,
} from '@/hooks/api/useInventory'
import { useOutletList } from '@/hooks/api/useOutlets'
import { formatShortDate } from '@/lib/format'
import { useAppProfile } from '@/lib/use-app-profile'
import { ApiClientRequestError } from '@/services/http'

export const Route = createFileRoute('/_app/master/inventory')({
  head: () => ({ meta: [{ title: 'Inventori · Babehwash Laundry' }] }),
  component: MasterInventoryPage,
})

function MasterInventoryPage() {
  const { role, me } = useAppProfile()
  const organizationId = me.activeOrganizationId
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [outletFilter, setOutletFilter] = useState('__all__')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [editing, setEditing] = useState<InventoryItemDTO | null>(null)
  const [adjusting, setAdjusting] = useState<InventoryItemDTO | null>(null)
  const [historyItem, setHistoryItem] = useState<InventoryItemDTO | null>(null)
  const [removing, setRemoving] = useState<InventoryItemDTO | null>(null)
  const [togglingId, setTogglingId] = useState<string | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim())
      setPage(1)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  const outletsQuery = useOutletList({ organizationId, page: 1, pageSize: 100 })
  const listQuery = useInventoryItemList({
    organizationId,
    page,
    pageSize,
    search: search || undefined,
    outletId: outletFilter === '__all__' ? undefined : outletFilter,
  })
  const updateItem = useUpdateInventoryItem()
  const deleteItem = useDeleteInventoryItem()

  async function toggleActive(item: InventoryItemDTO, nextActive: boolean) {
    setTogglingId(item.id)
    try {
      await updateItem.mutateAsync({
        params: { inventoryItemId: item.id, organizationId },
        body: { isActive: nextActive },
      })
    } catch {
      // Error toast is handled by useUpdateInventoryItem.
    } finally {
      setTogglingId((current) => (current === item.id ? null : current))
    }
  }

  const outletOptions: SelectOption<string>[] = [
    { value: '__all__', label: 'Semua outlet' },
    ...(outletsQuery.data?.items ?? []).map((outlet) => ({
      value: outlet.id,
      label: outlet.name,
    })),
  ]
  const outletNameById = new Map(
    (outletsQuery.data?.items ?? []).map((outlet) => [outlet.id, outlet.name] as const),
  )

  const items = listQuery.data?.items ?? []
  const total = listQuery.data?.total ?? 0
  const hasFilters = Boolean(search) || outletFilter !== '__all__'

  return (
    <RequireRole role={role} action="master.manage">
      <div className="mx-auto flex w-full max-w-6xl min-w-0 flex-col gap-6 *:min-w-0">
        <PageHeader
          title="Inventori"
          description="Stok bahan per outlet, restock, penyesuaian, dan riwayat gerakan."
        >
          <Button type="button" disabled={!organizationId} onClick={() => setIsCreateOpen(true)}>
            <PlusIcon className="size-4" aria-hidden="true" />
            Tambah bahan
          </Button>
        </PageHeader>
        <MasterNav />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_220px]">
          <SearchInput
            value={searchInput}
            placeholder="Cari nama atau SKU"
            aria-label="Cari inventori"
            onChange={(event) => setSearchInput(event.target.value)}
          />
          <SimpleSelect
            id="inventory-outlet-filter"
            ariaLabel="Filter outlet"
            options={outletOptions}
            value={outletFilter}
            onValueChange={(value) => {
              setOutletFilter(value)
              setPage(1)
            }}
          />
        </div>
        <InventoryListContent
          isPending={listQuery.isPending}
          isError={listQuery.isError}
          error={listQuery.error}
          onRetry={() => void listQuery.refetch()}
          items={items}
          total={total}
          page={page}
          pageSize={pageSize}
          hasFilters={hasFilters}
          outletNameById={outletNameById}
          togglingId={togglingId}
          onToggleActive={(item, nextActive) => void toggleActive(item, nextActive)}
          onEdit={setEditing}
          onDelete={setRemoving}
          onAdjust={setAdjusting}
          onHistory={setHistoryItem}
          onPageChange={setPage}
          onPageSizeChange={(next) => {
            setPageSize(next)
            setPage(1)
          }}
        />
      </div>

      <InventoryItemFormDialog
        open={isCreateOpen}
        mode="create"
        organizationId={organizationId}
        outletOptions={outletOptions.filter((option) => option.value !== '__all__')}
        onOpenChange={setIsCreateOpen}
      />
      <InventoryItemFormDialog
        open={editing !== null}
        mode="edit"
        organizationId={organizationId}
        outletOptions={outletOptions.filter((option) => option.value !== '__all__')}
        item={editing}
        onOpenChange={(open) => {
          if (!open) setEditing(null)
        }}
      />
      <InventoryAdjustDialog
        item={adjusting}
        organizationId={organizationId}
        onOpenChange={(open) => {
          if (!open) setAdjusting(null)
        }}
      />
      <InventoryHistoryDialog
        item={historyItem}
        organizationId={organizationId}
        onOpenChange={(open) => {
          if (!open) setHistoryItem(null)
        }}
      />
      <ConfirmDeleteDialog
        open={removing !== null}
        loading={deleteItem.isPending}
        title="Hapus bahan?"
        itemName={removing?.name ?? 'Bahan'}
        impactText="akan dihapus dari inventori outlet."
        confirmLabel="Hapus bahan"
        onOpenChange={(open) => {
          if (!open && !deleteItem.isPending) setRemoving(null)
        }}
        onConfirm={async () => {
          if (!removing) return
          await deleteItem.mutateAsync({ inventoryItemId: removing.id, organizationId })
          setRemoving(null)
        }}
      />
    </RequireRole>
  )
}

function InventoryListContent({
  isPending,
  isError,
  error,
  onRetry,
  items,
  total,
  page,
  pageSize,
  hasFilters,
  outletNameById,
  togglingId,
  onToggleActive,
  onEdit,
  onDelete,
  onAdjust,
  onHistory,
  onPageChange,
  onPageSizeChange,
}: {
  isPending: boolean
  isError: boolean
  error: unknown
  onRetry: () => void
  items: InventoryItemDTO[]
  total: number
  page: number
  pageSize: number
  hasFilters: boolean
  outletNameById: Map<string, string>
  togglingId: string | null
  onToggleActive: (item: InventoryItemDTO, nextActive: boolean) => void
  onEdit: (item: InventoryItemDTO) => void
  onDelete: (item: InventoryItemDTO) => void
  onAdjust: (item: InventoryItemDTO) => void
  onHistory: (item: InventoryItemDTO) => void
  onPageChange: (page: number) => void
  onPageSizeChange: (pageSize: number) => void
}) {
  if (isPending) {
    return <ResponsiveListSkeleton rows={5} columns={5} ariaLabel="Memuat inventori" />
  }
  if (isError) {
    return (
      <ErrorState
        description={error instanceof Error ? error.message : 'Inventori gagal dimuat.'}
        onRetry={onRetry}
      />
    )
  }
  if (items.length === 0) {
    return (
      <EmptyState
        icon={hasFilters ? SearchIcon : PackageIcon}
        title={hasFilters ? 'Tidak ada item yang cocok' : 'Belum ada inventori'}
        description={
          hasFilters ? 'Ubah filter atau kata kunci.' : 'Tambahkan stok bahan per outlet.'
        }
      />
    )
  }

  return (
    <ResponsiveDataList
      items={items}
      getKey={(item) => item.id}
      desktopTableHeader={
        <TableRow>
          <TableHead>Bahan</TableHead>
          <TableHead>Stok</TableHead>
          <TableHead>Outlet</TableHead>
          <TableHead>Status</TableHead>
          <TableHead className="text-right">Aksi</TableHead>
        </TableRow>
      }
      renderDesktopRow={(item) => (
        <InventoryDesktopRow
          item={item}
          outletName={outletNameById.get(item.outletId) ?? '—'}
          toggling={togglingId === item.id}
          onToggleActive={onToggleActive}
          onEdit={onEdit}
          onDelete={onDelete}
          onAdjust={onAdjust}
          onHistory={onHistory}
        />
      )}
      renderMobileCard={(item) => (
        <InventoryMobileCard
          item={item}
          toggling={togglingId === item.id}
          onToggleActive={onToggleActive}
          onEdit={onEdit}
          onDelete={onDelete}
          onAdjust={onAdjust}
          onHistory={onHistory}
        />
      )}
      pagination={{
        page,
        pageSize,
        total,
        itemLabel: 'bahan',
        ariaLabel: 'Paginasi inventori',
        onPageChange,
        onPageSizeChange,
      }}
    />
  )
}

function InventoryDesktopRow({
  item,
  outletName,
  toggling,
  onToggleActive,
  onEdit,
  onDelete,
  onAdjust,
  onHistory,
}: {
  item: InventoryItemDTO
  outletName: string
  toggling: boolean
  onToggleActive: (item: InventoryItemDTO, nextActive: boolean) => void
  onEdit: (item: InventoryItemDTO) => void
  onDelete: (item: InventoryItemDTO) => void
  onAdjust: (item: InventoryItemDTO) => void
  onHistory: (item: InventoryItemDTO) => void
}) {
  const lowStock = item.stockQty <= item.minStockQty
  return (
    <TableRow>
      <TableCell>
        <TruncatedText as="div" text={item.name} className="font-medium" />
        <p className="font-mono text-sm text-muted-foreground tabular-nums">{item.sku}</p>
      </TableCell>
      <TableCell>
        <span className="tabular-nums">
          {item.stockQty} {item.unit}
        </span>
        {lowStock ? (
          <Badge variant="due" className="ml-2">
            Menipis
          </Badge>
        ) : null}
        <p className="text-sm text-muted-foreground tabular-nums">Min {item.minStockQty}</p>
      </TableCell>
      <TableCell className="text-sm text-muted-foreground">{outletName}</TableCell>
      <TableCell>
        <ActiveStatusToggle
          active={item.isActive}
          pending={toggling}
          ariaLabel={`Ubah status aktif ${item.name}`}
          onCheckedChange={(checked) => onToggleActive(item, checked)}
        />
      </TableCell>
      <TableCell className="text-right">
        <RowActionButtons
          itemName={item.name}
          onEdit={() => onEdit(item)}
          onDelete={() => onDelete(item)}
          extraActions={
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-9"
                onClick={() => onAdjust(item)}
              >
                Sesuaikan
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="size-9"
                aria-label={`Riwayat ${item.name}`}
                onClick={() => onHistory(item)}
              >
                <HistoryIcon className="size-4" aria-hidden="true" />
              </Button>
            </>
          }
        />
      </TableCell>
    </TableRow>
  )
}

function InventoryMobileCard({
  item,
  toggling,
  onToggleActive,
  onEdit,
  onDelete,
  onAdjust,
  onHistory,
}: {
  item: InventoryItemDTO
  toggling: boolean
  onToggleActive: (item: InventoryItemDTO, nextActive: boolean) => void
  onEdit: (item: InventoryItemDTO) => void
  onDelete: (item: InventoryItemDTO) => void
  onAdjust: (item: InventoryItemDTO) => void
  onHistory: (item: InventoryItemDTO) => void
}) {
  const lowStock = item.stockQty <= item.minStockQty
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <TruncatedText as="div" text={item.name} className="font-semibold" />
          <p className="mt-1 text-sm tabular-nums">
            {item.stockQty} {item.unit}
            {lowStock ? (
              <Badge variant="due" className="ml-2">
                Menipis
              </Badge>
            ) : null}
          </p>
        </div>
        <ActiveStatusToggle
          active={item.isActive}
          pending={toggling}
          ariaLabel={`Ubah status aktif ${item.name}`}
          onCheckedChange={(checked) => onToggleActive(item, checked)}
        />
      </div>
      <div className="mt-3 flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => onAdjust(item)}>
          Sesuaikan
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={() => onHistory(item)}>
          Riwayat
        </Button>
        <RowActionButtons
          size="mobile"
          itemName={item.name}
          onEdit={() => onEdit(item)}
          onDelete={() => onDelete(item)}
        />
      </div>
    </Card>
  )
}

type InventoryFormValues = {
  outletId: string
  name: string
  sku: string
  unit: string
  stockQty: string
  minStockQty: string
  isActive: boolean
}

type ParsedInventoryForm =
  | { ok: false; error: string }
  | {
      ok: true
      data: {
        outletId: string
        name: string
        sku: string
        unit: string
        stockQty: number
        minStockQty: number
        isActive: boolean
      }
    }

function parseInventoryItemForm(
  mode: 'create' | 'edit',
  values: InventoryFormValues,
): ParsedInventoryForm {
  const name = values.name.trim()
  const sku = values.sku.trim()
  const unit = values.unit.trim()
  if (!name || !sku || !unit) {
    return { ok: false, error: 'Nama, SKU, dan satuan wajib diisi' }
  }
  if (mode === 'create' && !values.outletId) {
    return { ok: false, error: 'Pilih outlet' }
  }
  const stockQty = Number(values.stockQty.replace(',', '.'))
  const minStockQty = Number(values.minStockQty.replace(',', '.'))
  if (
    !Number.isFinite(stockQty) ||
    stockQty < 0 ||
    !Number.isFinite(minStockQty) ||
    minStockQty < 0
  ) {
    return { ok: false, error: 'Stok harus angka ≥ 0' }
  }
  return {
    ok: true,
    data: {
      outletId: values.outletId,
      name,
      sku,
      unit,
      stockQty,
      minStockQty,
      isActive: values.isActive,
    },
  }
}

function initialInventoryFormValues(
  item: InventoryItemDTO | null,
  outletOptions: readonly SelectOption<string>[],
): InventoryFormValues {
  if (item) {
    return {
      outletId: item.outletId,
      name: item.name,
      sku: item.sku,
      unit: item.unit,
      stockQty: String(item.stockQty),
      minStockQty: String(item.minStockQty),
      isActive: item.isActive,
    }
  }
  return {
    outletId: outletOptions[0]?.value ?? '',
    name: '',
    sku: '',
    unit: 'ml',
    stockQty: '0',
    minStockQty: '0',
    isActive: true,
  }
}

function InventoryItemFormDialog({
  open,
  mode,
  organizationId,
  outletOptions,
  item = null,
  onOpenChange,
}: {
  open: boolean
  mode: 'create' | 'edit'
  organizationId: string | null
  outletOptions: readonly SelectOption<string>[]
  item?: InventoryItemDTO | null
  onOpenChange: (open: boolean) => void
}) {
  const createItem = useCreateInventoryItem()
  const updateItem = useUpdateInventoryItem()
  const [form, setForm] = useState<InventoryFormValues>(() =>
    initialInventoryFormValues(item, outletOptions),
  )
  const [error, setError] = useState<string | null>(null)
  const resetKey = open ? (mode === 'create' ? 'create' : (item?.id ?? 'edit')) : null
  const [prevResetKey, setPrevResetKey] = useState<string | null>(resetKey)
  if (resetKey !== prevResetKey) {
    setPrevResetKey(resetKey)
    if (resetKey !== null) {
      setForm(initialInventoryFormValues(item, outletOptions))
      setError(null)
    }
  }
  const isPending = createItem.isPending || updateItem.isPending

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const parsed = parseInventoryItemForm(mode, form)
    if (!parsed.ok) {
      setError(parsed.error)
      return
    }

    try {
      setError(null)
      if (mode === 'create') {
        await createItem.mutateAsync({
          params: { organizationId },
          body: parsed.data,
        })
      } else if (item) {
        const { name: itemName, sku: itemSku, unit: itemUnit, minStockQty: minStock } = parsed.data
        await updateItem.mutateAsync({
          params: { inventoryItemId: item.id, organizationId },
          body: {
            name: itemName,
            sku: itemSku,
            unit: itemUnit,
            minStockQty: minStock,
            isActive: parsed.data.isActive,
          },
        })
      }
      onOpenChange(false)
    } catch (err) {
      setError(err instanceof ApiClientRequestError ? err.message : 'Gagal menyimpan bahan')
    }
  }

  return (
    <FormDrawer
      open={open}
      title={mode === 'create' ? 'Tambah bahan' : `Edit ${item?.name ?? 'bahan'}`}
      footer={
        <FormDrawerFooter
          formId="inventory-item-form"
          submitLabel="Simpan"
          loading={isPending}
          onCancel={() => onOpenChange(false)}
        />
      }
      onOpenChange={onOpenChange}
    >
      <form
        id="inventory-item-form"
        className="flex flex-col gap-4"
        onSubmit={(event) => void submit(event)}
      >
        <FormErrorAlert message={error} />
        {mode === 'create' ? (
          <FormField label="Outlet" htmlFor="inv-outlet" required>
            <SimpleSelect
              id="inv-outlet"
              ariaLabel="Outlet inventori"
              options={outletOptions}
              value={form.outletId}
              disabled={isPending || outletOptions.length === 0}
              onValueChange={(value) => setForm((prev) => ({ ...prev, outletId: value }))}
            />
          </FormField>
        ) : null}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label="Nama" htmlFor="inv-name" required>
            <Input
              id="inv-name"
              value={form.name}
              disabled={isPending}
              onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
            />
          </FormField>
          <FormField label="SKU" htmlFor="inv-sku" required>
            <Input
              id="inv-sku"
              value={form.sku}
              disabled={isPending}
              className="font-mono"
              onChange={(e) => setForm((prev) => ({ ...prev, sku: e.target.value }))}
            />
          </FormField>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <FormField label="Satuan" htmlFor="inv-unit" required>
            <Input
              id="inv-unit"
              value={form.unit}
              disabled={isPending}
              onChange={(e) => setForm((prev) => ({ ...prev, unit: e.target.value }))}
            />
          </FormField>
          {mode === 'create' ? (
            <FormField label="Stok awal" htmlFor="inv-stock">
              <Input
                id="inv-stock"
                inputMode="decimal"
                value={form.stockQty}
                disabled={isPending}
                className="tabular-nums"
                onChange={(e) => setForm((prev) => ({ ...prev, stockQty: e.target.value }))}
              />
            </FormField>
          ) : null}
          <FormField label="Stok minimum" htmlFor="inv-min">
            <Input
              id="inv-min"
              inputMode="decimal"
              value={form.minStockQty}
              disabled={isPending}
              className="tabular-nums"
              onChange={(e) => setForm((prev) => ({ ...prev, minStockQty: e.target.value }))}
            />
          </FormField>
        </div>
        <ActiveStatusField
          label="Bahan aktif"
          description="Tampilkan bahan ini di resep layanan dan penyesuaian stok."
          checked={form.isActive}
          disabled={isPending}
          onCheckedChange={(checked) => setForm((prev) => ({ ...prev, isActive: checked }))}
        />
      </form>
    </FormDrawer>
  )
}

function InventoryAdjustDialog({
  item,
  organizationId,
  onOpenChange,
}: {
  item: InventoryItemDTO | null
  organizationId: string | null
  onOpenChange: (open: boolean) => void
}) {
  const adjust = useApplyInventoryAdjustment()
  const [movementType, setMovementType] = useState<'restock' | 'manual_adjust'>('restock')
  const [quantity, setQuantity] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const resetKey = item?.id ?? null
  const [prevResetKey, setPrevResetKey] = useState<string | null>(resetKey)
  if (resetKey !== prevResetKey) {
    setPrevResetKey(resetKey)
    if (resetKey !== null) {
      setMovementType('restock')
      setQuantity('')
      setNote('')
      setError(null)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!item) return
    const qty = Number(quantity.replace(',', '.'))
    if (!Number.isFinite(qty) || qty === 0) {
      setError('Kuantitas tidak boleh 0')
      return
    }
    try {
      setError(null)
      await adjust.mutateAsync({
        params: { organizationId },
        body: {
          inventoryItemId: item.id,
          movementType,
          quantity: qty,
          note: note.trim() || undefined,
        },
      })
      onOpenChange(false)
    } catch (err) {
      setError(err instanceof ApiClientRequestError ? err.message : 'Gagal menyesuaikan stok')
    }
  }

  return (
    <FormDrawer
      open={item !== null}
      title={item ? `Sesuaikan · ${item.name}` : 'Sesuaikan stok'}
      description={item ? `Stok saat ini: ${item.stockQty} ${item.unit}` : undefined}
      footer={
        <FormDrawerFooter
          formId="inventory-adjust-form"
          submitLabel="Simpan"
          loading={adjust.isPending}
          onCancel={() => onOpenChange(false)}
        />
      }
      onOpenChange={onOpenChange}
    >
      <form
        id="inventory-adjust-form"
        className="flex flex-col gap-4"
        onSubmit={(event) => void submit(event)}
      >
        <FormErrorAlert message={error} />
        <FormField label="Jenis" htmlFor="adj-type" required>
          <SimpleSelect
            id="adj-type"
            ariaLabel="Jenis penyesuaian"
            options={[
              { value: 'restock', label: 'Restock' },
              { value: 'manual_adjust', label: 'Penyesuaian manual' },
            ]}
            value={movementType}
            disabled={adjust.isPending}
            onValueChange={(value) => setMovementType(value)}
          />
        </FormField>
        <FormField
          label="Kuantitas"
          htmlFor="adj-qty"
          required
          helperText="Gunakan angka negatif untuk mengurangi stok pada penyesuaian manual."
        >
          <Input
            id="adj-qty"
            inputMode="decimal"
            value={quantity}
            disabled={adjust.isPending}
            className="tabular-nums"
            onChange={(e) => setQuantity(e.target.value)}
          />
        </FormField>
        <FormField label="Catatan" htmlFor="adj-note">
          <Textarea
            id="adj-note"
            value={note}
            disabled={adjust.isPending}
            rows={2}
            onChange={(e) => setNote(e.target.value)}
          />
        </FormField>
      </form>
    </FormDrawer>
  )
}

function InventoryHistoryDialog({
  item,
  organizationId,
  onOpenChange,
}: {
  item: InventoryItemDTO | null
  organizationId: string | null
  onOpenChange: (open: boolean) => void
}) {
  const movementsQuery = useInventoryMovementList({
    organizationId,
    inventoryItemId: item?.id,
    page: 1,
    pageSize: 20,
    enabled: Boolean(item?.id),
  })
  const movements = movementsQuery.data?.items ?? []

  return (
    <Dialog
      open={item !== null}
      title={item ? `Riwayat · ${item.name}` : 'Riwayat stok'}
      className="max-w-xl"
      footer={
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          Tutup
        </Button>
      }
      onOpenChange={onOpenChange}
    >
      {movementsQuery.isPending ? (
        <ResponsiveListSkeleton rows={4} columns={3} ariaLabel="Memuat riwayat stok" />
      ) : movements.length === 0 ? (
        <p className="rounded-xl bg-muted/40 px-3.5 py-2.5 text-sm text-muted-foreground">
          Belum ada pergerakan stok.
        </p>
      ) : (
        <ul className="space-y-2">
          {movements.map((movement: InventoryMovementDTO) => (
            <li
              key={movement.id}
              className="flex items-start justify-between gap-3 rounded-xl bg-muted/30 px-3 py-2.5 ring-1 ring-foreground/6"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">
                  {INVENTORY_MOVEMENT_LABEL[movement.movementType]}
                </p>
                <p className="text-sm text-muted-foreground">
                  {formatShortDate(movement.createdAt)}
                  {movement.note ? ` · ${movement.note}` : ''}
                </p>
              </div>
              <span
                className={
                  movement.quantity < 0
                    ? 'text-sm font-medium text-destructive tabular-nums'
                    : 'text-sm font-medium text-income tabular-nums'
                }
              >
                {movement.quantity > 0 ? '+' : ''}
                {movement.quantity}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  )
}

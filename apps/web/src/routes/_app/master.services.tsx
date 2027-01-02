import {
  PRICING_UNIT_LIST,
  type PricingUnitDTO,
  type ProductionStageDTO,
  type ServiceDTO,
} from '@babehwash-laundry-beta/shared/contracts'
import { createFileRoute } from '@tanstack/react-router'
import { PlusIcon, SearchIcon, ShirtIcon } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { RequireRole } from '@/components/auth/access'
import { ActiveStatusField, ActiveStatusToggle } from '@/components/master/active-status'
import { PRICING_UNIT_LABEL } from '@/components/master/labels'
import { MasterNav } from '@/components/master/master-nav'
import { ServiceRecipeEditor } from '@/components/master/service-recipe-editor'
import { WorkflowStepsEditor } from '@/components/master/workflow-steps-editor'
import { PageHeader } from '@/components/layout/page-header'
import { Badge } from '@/components/ui/badge'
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
import { Textarea } from '@/components/ui/textarea'
import { TruncatedText } from '@/components/ui/tooltip'
import { useInventoryItemList, useServiceInventoryUsageList } from '@/hooks/api/useInventory'
import {
  useCreateService,
  useDeleteService,
  useServiceList,
  useUpdateService,
} from '@/hooks/api/useMasterData'
import { useOutletList } from '@/hooks/api/useOutlets'
import { formatCurrency, parseCurrencyInput } from '@/lib/format'
import { useAppProfile } from '@/lib/use-app-profile'
import { ApiClientRequestError } from '@/services/http'

export const Route = createFileRoute('/_app/master/services')({
  head: () => ({ meta: [{ title: 'Layanan · Babehwash Laundry' }] }),
  component: MasterServicesPage,
})

const PRICING_OPTIONS: readonly SelectOption<PricingUnitDTO>[] = PRICING_UNIT_LIST.map((unit) => ({
  value: unit,
  label: PRICING_UNIT_LABEL[unit],
}))

const ALL_OUTLETS_VALUE = '__all__'
const MAX_TERMS_LENGTH = 4000

type ServiceFormState = {
  outletId: string
  name: string
  code: string
  pricingUnit: PricingUnitDTO
  unitPrice: string
  workflowSteps: ProductionStageDTO[]
  estimatedHours: string
  termsAndConditions: string
  isActive: boolean
}

const emptyServiceForm = (): ServiceFormState => ({
  outletId: ALL_OUTLETS_VALUE,
  name: '',
  code: '',
  pricingUnit: 'kg',
  unitPrice: '0',
  workflowSteps: ['input', 'cuci', 'kering', 'setrika', 'pengemasan'],
  estimatedHours: '',
  termsAndConditions: '',
  isActive: true,
})

function MasterServicesPage() {
  const { role, me } = useAppProfile()
  const organizationId = me.activeOrganizationId
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [editing, setEditing] = useState<ServiceDTO | null>(null)
  const [removing, setRemoving] = useState<ServiceDTO | null>(null)
  const [recipeService, setRecipeService] = useState<ServiceDTO | null>(null)
  const [togglingId, setTogglingId] = useState<string | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim())
      setPage(1)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  const listQuery = useServiceList({
    organizationId,
    page,
    pageSize,
    search: search || undefined,
  })
  const outletsQuery = useOutletList({ organizationId, page: 1, pageSize: 100 })
  const deleteService = useDeleteService()
  const updateService = useUpdateService()

  async function toggleActive(item: ServiceDTO, isActive: boolean) {
    setTogglingId(item.id)
    try {
      await updateService.mutateAsync({
        params: { serviceId: item.id, organizationId },
        body: { isActive },
      })
    } catch {
      // Error toast is handled by useUpdateService.
    } finally {
      setTogglingId((current) => (current === item.id ? null : current))
    }
  }

  const outletNameById = new Map(
    (outletsQuery.data?.items ?? []).map((outlet) => [outlet.id, outlet.name] as const),
  )
  const items = listQuery.data?.items ?? []
  const total = listQuery.data?.total ?? 0

  const outletOptions: SelectOption<string>[] = [
    { value: ALL_OUTLETS_VALUE, label: 'Semua outlet' },
    ...(outletsQuery.data?.items ?? []).map((outlet) => ({
      value: outlet.id,
      label: outlet.name,
    })),
  ]

  return (
    <RequireRole role={role} action="master.manage">
      <div className="mx-auto flex w-full max-w-6xl min-w-0 flex-col gap-6 *:min-w-0">
        <PageHeader
          title="Layanan"
          description="Produk laundry, harga, tahapan produksi, dan resep bahan."
        >
          <Button type="button" disabled={!organizationId} onClick={() => setIsCreateOpen(true)}>
            <PlusIcon className="size-4" aria-hidden="true" />
            Tambah layanan
          </Button>
        </PageHeader>
        <MasterNav />
        <SearchInput
          value={searchInput}
          placeholder="Cari nama atau kode layanan"
          aria-label="Cari layanan"
          onChange={(event) => setSearchInput(event.target.value)}
        />
        <ServiceListContent
          isPending={listQuery.isPending}
          isError={listQuery.isError}
          error={listQuery.error}
          items={items}
          total={total}
          search={search}
          page={page}
          pageSize={pageSize}
          outletNameById={outletNameById}
          togglingId={togglingId}
          onRetry={() => void listQuery.refetch()}
          onToggleActive={(item, checked) => void toggleActive(item, checked)}
          onEdit={setEditing}
          onDelete={setRemoving}
          onManageRecipe={setRecipeService}
          onPageChange={setPage}
          onPageSizeChange={(next) => {
            setPageSize(next)
            setPage(1)
          }}
        />
      </div>

      <ServiceFormDialog
        open={isCreateOpen}
        mode="create"
        organizationId={organizationId}
        outletOptions={outletOptions}
        onOpenChange={setIsCreateOpen}
      />
      <ServiceFormDialog
        open={editing !== null}
        mode="edit"
        organizationId={organizationId}
        outletOptions={outletOptions}
        service={editing}
        onOpenChange={(open) => {
          if (!open) setEditing(null)
        }}
      />
      <ServiceRecipeDialog
        service={recipeService}
        organizationId={organizationId}
        onOpenChange={(open) => {
          if (!open) setRecipeService(null)
        }}
      />
      <ConfirmDeleteDialog
        open={removing !== null}
        loading={deleteService.isPending}
        title="Hapus layanan?"
        itemName={removing?.name ?? 'Layanan'}
        impactText="akan dihapus dari daftar master."
        confirmLabel="Hapus layanan"
        onOpenChange={(open) => {
          if (!open && !deleteService.isPending) setRemoving(null)
        }}
        onConfirm={async () => {
          if (!removing) return
          await deleteService.mutateAsync({ serviceId: removing.id, organizationId })
          setRemoving(null)
        }}
      />
    </RequireRole>
  )
}

function ServiceListContent({
  isPending,
  isError,
  error,
  items,
  total,
  search,
  page,
  pageSize,
  outletNameById,
  togglingId,
  onRetry,
  onToggleActive,
  onEdit,
  onDelete,
  onManageRecipe,
  onPageChange,
  onPageSizeChange,
}: {
  isPending: boolean
  isError: boolean
  error: unknown
  items: ServiceDTO[]
  total: number
  search: string
  page: number
  pageSize: number
  outletNameById: Map<string, string>
  togglingId: string | null
  onRetry: () => void
  onToggleActive: (item: ServiceDTO, checked: boolean) => void
  onEdit: (item: ServiceDTO) => void
  onDelete: (item: ServiceDTO) => void
  onManageRecipe: (item: ServiceDTO) => void
  onPageChange: (page: number) => void
  onPageSizeChange: (pageSize: number) => void
}) {
  if (isPending) {
    return <ResponsiveListSkeleton rows={5} columns={5} ariaLabel="Memuat daftar layanan" />
  }
  if (isError) {
    return (
      <ErrorState
        description={error instanceof Error ? error.message : 'Daftar layanan gagal dimuat.'}
        onRetry={onRetry}
      />
    )
  }
  if (items.length === 0) {
    return (
      <EmptyState
        icon={search ? SearchIcon : ShirtIcon}
        title={search ? 'Tidak ada layanan yang cocok' : 'Belum ada layanan'}
        description={
          search ? 'Ubah kata kunci pencarian.' : 'Tambahkan layanan, harga, dan tahapan produksi.'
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
          <TableHead>Layanan</TableHead>
          <TableHead>Harga</TableHead>
          <TableHead>Tahapan</TableHead>
          <TableHead>Status</TableHead>
          <TableHead className="text-right">Aksi</TableHead>
        </TableRow>
      }
      renderDesktopRow={(item) => (
        <TableRow>
          <TableCell>
            <div className="flex min-w-0 items-center gap-2">
              <TruncatedText as="div" text={item.name} className="font-medium" />
              {item.termsAndConditions?.trim() ? (
                <Badge
                  variant="muted"
                  className="shrink-0 px-2 py-0.5"
                  title="Memiliki syarat & ketentuan"
                >
                  S&amp;K
                </Badge>
              ) : null}
            </div>
            <p className="text-sm text-muted-foreground">
              <span className="font-mono tabular-nums">{item.code}</span>
              {item.outletId
                ? ` · ${outletNameById.get(item.outletId) ?? 'Outlet'}`
                : ' · Semua outlet'}
            </p>
          </TableCell>
          <TableCell className="tabular-nums">
            {formatCurrency(item.unitPrice)}
            <span className="text-muted-foreground"> / {PRICING_UNIT_LABEL[item.pricingUnit]}</span>
          </TableCell>
          <TableCell className="text-sm text-muted-foreground tabular-nums">
            {item.workflowSteps.length} tahap
          </TableCell>
          <TableCell>
            <ActiveStatusToggle
              active={item.isActive}
              pending={togglingId === item.id}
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
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="min-h-9"
                  onClick={() => onManageRecipe(item)}
                >
                  Resep
                </Button>
              }
            />
          </TableCell>
        </TableRow>
      )}
      renderMobileCard={(item) => (
        <Card className="p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex min-w-0 items-center gap-2">
                <TruncatedText as="div" text={item.name} className="font-semibold" />
                {item.termsAndConditions?.trim() ? (
                  <Badge
                    variant="muted"
                    className="shrink-0 px-2 py-0.5"
                    title="Memiliki syarat & ketentuan"
                  >
                    S&amp;K
                  </Badge>
                ) : null}
              </div>
              <p className="mt-1 text-sm text-muted-foreground tabular-nums">
                {formatCurrency(item.unitPrice)} / {PRICING_UNIT_LABEL[item.pricingUnit]}
              </p>
            </div>
            <ActiveStatusToggle
              active={item.isActive}
              pending={togglingId === item.id}
              ariaLabel={`Ubah status aktif ${item.name}`}
              onCheckedChange={(checked) => onToggleActive(item, checked)}
            />
          </div>
          <div className="mt-3 flex justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => onManageRecipe(item)}>
              Resep
            </Button>
            <RowActionButtons
              size="mobile"
              itemName={item.name}
              onEdit={() => onEdit(item)}
              onDelete={() => onDelete(item)}
            />
          </div>
        </Card>
      )}
      pagination={{
        page,
        pageSize,
        total,
        itemLabel: 'layanan',
        ariaLabel: 'Paginasi layanan',
        onPageChange,
        onPageSizeChange,
      }}
    />
  )
}

function ServiceFormDialog({
  open,
  mode,
  organizationId,
  outletOptions,
  service = null,
  onOpenChange,
}: {
  open: boolean
  mode: 'create' | 'edit'
  organizationId: string | null
  outletOptions: readonly SelectOption<string>[]
  service?: ServiceDTO | null
  onOpenChange: (open: boolean) => void
}) {
  const createService = useCreateService()
  const updateService = useUpdateService()
  const [form, setForm] = useState<ServiceFormState>(() =>
    service
      ? {
          outletId: service.outletId ?? ALL_OUTLETS_VALUE,
          name: service.name,
          code: service.code,
          pricingUnit: service.pricingUnit,
          unitPrice: String(service.unitPrice),
          workflowSteps: [...service.workflowSteps],
          estimatedHours: service.estimatedHours != null ? String(service.estimatedHours) : '',
          termsAndConditions: service.termsAndConditions ?? '',
          isActive: service.isActive,
        }
      : emptyServiceForm(),
  )
  const [error, setError] = useState<string | null>(null)
  const resetKey = open ? (mode === 'create' ? 'create' : (service?.id ?? 'edit')) : null
  const [prevResetKey, setPrevResetKey] = useState<string | null>(resetKey)
  if (resetKey !== prevResetKey) {
    setPrevResetKey(resetKey)
    if (resetKey !== null) {
      setForm(
        service
          ? {
              outletId: service.outletId ?? ALL_OUTLETS_VALUE,
              name: service.name,
              code: service.code,
              pricingUnit: service.pricingUnit,
              unitPrice: String(service.unitPrice),
              workflowSteps: [...service.workflowSteps],
              estimatedHours: service.estimatedHours != null ? String(service.estimatedHours) : '',
              termsAndConditions: service.termsAndConditions ?? '',
              isActive: service.isActive,
            }
          : emptyServiceForm(),
      )
      setError(null)
    }
  }
  const isPending = createService.isPending || updateService.isPending

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = form.name.trim()
    const code = form.code.trim()
    if (!name || !code) {
      setError('Nama dan kode wajib diisi')
      return
    }
    if (form.workflowSteps.length === 0) {
      setError('Pilih minimal satu tahapan produksi')
      return
    }
    const unitPrice = Number(parseCurrencyInput(form.unitPrice) || '0')
    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      setError('Harga tidak valid')
      return
    }
    const estimatedHours = form.estimatedHours.trim() === '' ? null : Number(form.estimatedHours)
    if (estimatedHours !== null && (!Number.isInteger(estimatedHours) || estimatedHours < 0)) {
      setError('Estimasi jam harus bilangan bulat ≥ 0')
      return
    }
    const termsAndConditions = form.termsAndConditions.trim()
    if (termsAndConditions.length > MAX_TERMS_LENGTH) {
      setError('Syarat & ketentuan maksimal 4.000 karakter')
      return
    }

    const body = {
      outletId: form.outletId === ALL_OUTLETS_VALUE ? null : form.outletId,
      name,
      code,
      pricingUnit: form.pricingUnit,
      unitPrice,
      workflowSteps: form.workflowSteps,
      estimatedHours,
      termsAndConditions: termsAndConditions || null,
      isActive: form.isActive,
    }

    try {
      setError(null)
      if (mode === 'create') {
        await createService.mutateAsync({ params: { organizationId }, body })
      } else if (service) {
        await updateService.mutateAsync({
          params: { serviceId: service.id, organizationId },
          body,
        })
      }
      onOpenChange(false)
    } catch (err) {
      setError(
        err instanceof ApiClientRequestError
          ? err.message
          : mode === 'create'
            ? 'Gagal menambahkan layanan'
            : 'Gagal memperbarui layanan',
      )
    }
  }

  return (
    <FormDrawer
      open={open}
      size="lg"
      title={mode === 'create' ? 'Tambah layanan' : `Edit ${service?.name ?? 'layanan'}`}
      footer={
        <FormDrawerFooter
          formId="service-form"
          submitLabel="Simpan"
          loading={isPending}
          onCancel={() => onOpenChange(false)}
        />
      }
      onOpenChange={onOpenChange}
    >
      <form
        id="service-form"
        className="flex flex-col gap-4"
        onSubmit={(event) => void submit(event)}
      >
        <FormErrorAlert message={error} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label="Nama" htmlFor="service-name" required>
            <Input
              id="service-name"
              value={form.name}
              disabled={isPending}
              onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
            />
          </FormField>
          <FormField label="Kode" htmlFor="service-code" required>
            <Input
              id="service-code"
              value={form.code}
              disabled={isPending}
              className="font-mono"
              onChange={(event) => setForm((prev) => ({ ...prev, code: event.target.value }))}
            />
          </FormField>
        </div>
        <FormField label="Outlet" htmlFor="service-outlet">
          <SimpleSelect
            id="service-outlet"
            ariaLabel="Outlet layanan"
            options={outletOptions}
            value={form.outletId}
            disabled={isPending}
            onValueChange={(value) => setForm((prev) => ({ ...prev, outletId: value }))}
          />
        </FormField>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label="Satuan harga" htmlFor="service-unit" required>
            <SimpleSelect
              id="service-unit"
              ariaLabel="Satuan harga"
              options={PRICING_OPTIONS}
              value={form.pricingUnit}
              disabled={isPending}
              onValueChange={(value) => setForm((prev) => ({ ...prev, pricingUnit: value }))}
            />
          </FormField>
          <FormField label="Harga" htmlFor="service-price" required>
            <CurrencyInput
              id="service-price"
              value={form.unitPrice}
              disabled={isPending}
              onValueChange={(value) => setForm((prev) => ({ ...prev, unitPrice: value }))}
            />
          </FormField>
        </div>
        <FormField label="Estimasi jam" htmlFor="service-hours">
          <Input
            id="service-hours"
            inputMode="numeric"
            value={form.estimatedHours}
            disabled={isPending}
            className="tabular-nums"
            placeholder="Opsional"
            onChange={(event) =>
              setForm((prev) => ({ ...prev, estimatedHours: event.target.value }))
            }
          />
        </FormField>
        <FormField label="Tahapan produksi" htmlFor="service-workflow" required>
          <WorkflowStepsEditor
            value={form.workflowSteps}
            disabled={isPending}
            onChange={(workflowSteps) => setForm((prev) => ({ ...prev, workflowSteps }))}
          />
        </FormField>
        <FormField
          label="Syarat & ketentuan"
          htmlFor="service-tnc"
          helperText="Opsional, maksimal 4.000 karakter."
        >
          <Textarea
            id="service-tnc"
            value={form.termsAndConditions}
            disabled={isPending}
            rows={4}
            maxLength={MAX_TERMS_LENGTH}
            placeholder="Aturan khusus layanan ini (jika ada)"
            onChange={(event) =>
              setForm((prev) => ({ ...prev, termsAndConditions: event.target.value }))
            }
          />
        </FormField>
        <ActiveStatusField
          label="Layanan aktif"
          description="Tampilkan layanan ini di kasir saat membuat pesanan."
          checked={form.isActive}
          disabled={isPending}
          onCheckedChange={(checked) => setForm((prev) => ({ ...prev, isActive: checked }))}
        />
      </form>
    </FormDrawer>
  )
}

function ServiceRecipeDialog({
  service,
  organizationId,
  onOpenChange,
}: {
  service: ServiceDTO | null
  organizationId: string | null
  onOpenChange: (open: boolean) => void
}) {
  const usagesQuery = useServiceInventoryUsageList({
    organizationId,
    serviceId: service?.id,
    page: 1,
    pageSize: 100,
    enabled: Boolean(service?.id),
  })
  const inventoryQuery = useInventoryItemList({
    organizationId,
    page: 1,
    pageSize: 100,
    enabled: Boolean(service?.id),
  })

  return (
    <FormDrawer
      open={service !== null}
      size="lg"
      title={service ? `Resep · ${service.name}` : 'Resep bahan'}
      description="Bahan inventori yang dipotong otomatis per unit layanan."
      footer={
        <Button
          type="button"
          variant="outline"
          className="min-h-11 w-full sm:w-auto"
          onClick={() => onOpenChange(false)}
        >
          Tutup
        </Button>
      }
      onOpenChange={onOpenChange}
    >
      {service ? (
        usagesQuery.isPending || inventoryQuery.isPending ? (
          <ResponsiveListSkeleton rows={3} columns={2} ariaLabel="Memuat resep" />
        ) : (
          <ServiceRecipeEditor
            serviceId={service.id}
            organizationId={organizationId}
            usageList={usagesQuery.data?.items ?? []}
            inventoryItemList={inventoryQuery.data?.items ?? []}
          />
        )
      ) : null}
    </FormDrawer>
  )
}

import type { PaymentMethodDTO } from '@babehwash-laundry-beta/shared/contracts'
import { createFileRoute } from '@tanstack/react-router'
import { CreditCardIcon, PlusIcon, SearchIcon } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { RequireRole } from '@/components/auth/access'
import { ActiveStatusField, ActiveStatusToggle } from '@/components/master/active-status'
import { PAYMENT_METHOD_CODE_HINT } from '@/components/master/labels'
import { MasterNav } from '@/components/master/master-nav'
import { PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ConfirmDeleteDialog } from '@/components/ui/dialog'
import { FormDrawer, FormDrawerFooter } from '@/components/ui/drawer'
import { FormErrorAlert, FormField } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { DEFAULT_PAGE_SIZE } from '@/components/ui/pagination'
import { ResponsiveDataList } from '@/components/ui/responsive-data-list'
import { RowActionButtons } from '@/components/ui/row-actions'
import { SearchInput } from '@/components/ui/search-input'
import { EmptyState, ErrorState, ResponsiveListSkeleton } from '@/components/ui/states'
import { TableCell, TableHead, TableRow } from '@/components/ui/table'
import { TruncatedText } from '@/components/ui/tooltip'
import {
  useCreatePaymentMethod,
  useDeletePaymentMethod,
  usePaymentMethodList,
  useUpdatePaymentMethod,
} from '@/hooks/api/useMasterData'
import { useAppProfile } from '@/lib/use-app-profile'
import { ApiClientRequestError } from '@/services/http'

export const Route = createFileRoute('/_app/master/payment-methods')({
  head: () => ({ meta: [{ title: 'Metode bayar · Babehwash Laundry' }] }),
  component: MasterPaymentMethodsPage,
})

function MasterPaymentMethodsPage() {
  const { role, me } = useAppProfile()
  const organizationId = me.activeOrganizationId
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [editing, setEditing] = useState<PaymentMethodDTO | null>(null)
  const [removing, setRemoving] = useState<PaymentMethodDTO | null>(null)
  const [togglingId, setTogglingId] = useState<string | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim())
      setPage(1)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  const listQuery = usePaymentMethodList({
    organizationId,
    page,
    pageSize,
    search: search || undefined,
  })
  const updateMethod = useUpdatePaymentMethod()
  const deleteMethod = useDeletePaymentMethod()
  const items = listQuery.data?.items ?? []
  const total = listQuery.data?.total ?? 0

  async function toggleActive(item: PaymentMethodDTO, next: boolean) {
    setTogglingId(item.id)
    try {
      await updateMethod.mutateAsync({
        params: { paymentMethodId: item.id, organizationId },
        body: { isActive: next },
      })
    } catch {
      // Error toast is handled by useUpdatePaymentMethod.
    } finally {
      setTogglingId(null)
    }
  }

  let content
  if (listQuery.isPending) {
    content = <ResponsiveListSkeleton rows={4} columns={4} ariaLabel="Memuat metode bayar" />
  } else if (listQuery.isError) {
    content = (
      <ErrorState
        description={
          listQuery.error instanceof Error
            ? listQuery.error.message
            : 'Metode pembayaran gagal dimuat.'
        }
        onRetry={() => void listQuery.refetch()}
      />
    )
  } else if (items.length === 0) {
    content = (
      <EmptyState
        icon={search ? SearchIcon : CreditCardIcon}
        title={search ? 'Tidak ada metode yang cocok' : 'Belum ada metode bayar'}
        description={
          search
            ? 'Ubah kata kunci pencarian.'
            : 'Tambahkan metode seperti cash, transfer, atau qris.'
        }
      />
    )
  } else {
    content = (
      <ResponsiveDataList
        items={items}
        getKey={(item) => item.id}
        desktopTableHeader={
          <TableRow>
            <TableHead>Metode</TableHead>
            <TableHead>Kode</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Aksi</TableHead>
          </TableRow>
        }
        renderDesktopRow={(item) => (
          <TableRow>
            <TableCell>
              <TruncatedText as="span" text={item.name} className="font-medium" />
            </TableCell>
            <TableCell className="font-mono text-sm tabular-nums">{item.code}</TableCell>
            <TableCell>
              <ActiveStatusToggle
                active={item.isActive}
                disabled={!organizationId}
                pending={togglingId === item.id}
                ariaLabel={`Ubah status aktif ${item.name}`}
                onCheckedChange={(next) => void toggleActive(item, next)}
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
                <p className="mt-1 font-mono text-sm text-muted-foreground tabular-nums">
                  {item.code}
                </p>
              </div>
              <ActiveStatusToggle
                active={item.isActive}
                disabled={!organizationId}
                pending={togglingId === item.id}
                ariaLabel={`Ubah status aktif ${item.name}`}
                onCheckedChange={(next) => void toggleActive(item, next)}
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
          itemLabel: 'metode',
          ariaLabel: 'Paginasi metode bayar',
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
        <PageHeader title="Metode bayar" description="Cash, transfer, QRIS, dan metode lain.">
          <Button type="button" disabled={!organizationId} onClick={() => setIsCreateOpen(true)}>
            <PlusIcon className="size-4" aria-hidden="true" />
            Tambah metode
          </Button>
        </PageHeader>
        <MasterNav />
        <SearchInput
          value={searchInput}
          placeholder="Cari nama atau kode"
          aria-label="Cari metode bayar"
          onChange={(event) => setSearchInput(event.target.value)}
        />
        {content}
      </div>

      <PaymentMethodFormDialog
        open={isCreateOpen}
        mode="create"
        organizationId={organizationId}
        onOpenChange={setIsCreateOpen}
      />
      <PaymentMethodFormDialog
        open={editing !== null}
        mode="edit"
        organizationId={organizationId}
        method={editing}
        onOpenChange={(open) => {
          if (!open) setEditing(null)
        }}
      />
      <ConfirmDeleteDialog
        open={removing !== null}
        loading={deleteMethod.isPending}
        title="Hapus metode bayar?"
        itemName={removing?.name ?? 'Metode'}
        impactText="akan dihapus dari daftar master."
        confirmLabel="Hapus metode"
        onOpenChange={(open) => {
          if (!open && !deleteMethod.isPending) setRemoving(null)
        }}
        onConfirm={async () => {
          if (!removing) return
          await deleteMethod.mutateAsync({ paymentMethodId: removing.id, organizationId })
          setRemoving(null)
        }}
      />
    </RequireRole>
  )
}

function initialPaymentMethodForm(method: PaymentMethodDTO | null) {
  return {
    name: method?.name ?? '',
    code: method?.code ?? '',
    isActive: method?.isActive ?? true,
  }
}

function PaymentMethodFormDialog({
  open,
  mode,
  organizationId,
  method = null,
  onOpenChange,
}: {
  open: boolean
  mode: 'create' | 'edit'
  organizationId: string | null
  method?: PaymentMethodDTO | null
  onOpenChange: (open: boolean) => void
}) {
  const createMethod = useCreatePaymentMethod()
  const updateMethod = useUpdatePaymentMethod()
  const [form, setForm] = useState(() => initialPaymentMethodForm(method))
  const { name, code, isActive } = form
  const setName = (value: string) => setForm((prev) => ({ ...prev, name: value }))
  const setCode = (value: string) => setForm((prev) => ({ ...prev, code: value }))
  const setIsActive = (value: boolean) => setForm((prev) => ({ ...prev, isActive: value }))
  const [error, setError] = useState<string | null>(null)
  const resetKey = open ? (mode === 'create' ? 'create' : (method?.id ?? 'edit')) : null
  const [prevResetKey, setPrevResetKey] = useState<string | null>(resetKey)
  if (resetKey !== prevResetKey) {
    setPrevResetKey(resetKey)
    if (resetKey !== null) {
      setForm(initialPaymentMethodForm(method))
      setError(null)
    }
  }
  const isPending = createMethod.isPending || updateMethod.isPending

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!name.trim() || !code.trim()) {
      setError('Nama dan kode wajib diisi')
      return
    }
    const body = { name: name.trim(), code: code.trim().toLowerCase(), isActive }
    try {
      setError(null)
      if (mode === 'create') {
        await createMethod.mutateAsync({ params: { organizationId }, body })
      } else if (method) {
        await updateMethod.mutateAsync({
          params: { paymentMethodId: method.id, organizationId },
          body,
        })
      }
      onOpenChange(false)
    } catch (err) {
      setError(err instanceof ApiClientRequestError ? err.message : 'Gagal menyimpan metode')
    }
  }

  return (
    <FormDrawer
      open={open}
      title={mode === 'create' ? 'Tambah metode bayar' : `Edit ${method?.name ?? 'metode'}`}
      footer={
        <FormDrawerFooter
          formId="payment-method-form"
          submitLabel="Simpan"
          loading={isPending}
          onCancel={() => onOpenChange(false)}
        />
      }
      onOpenChange={onOpenChange}
    >
      <form
        id="payment-method-form"
        className="flex flex-col gap-4"
        onSubmit={(event) => void submit(event)}
      >
        <FormErrorAlert message={error} />
        <FormField label="Nama" htmlFor="pm-name" required>
          <Input
            id="pm-name"
            value={name}
            disabled={isPending}
            onChange={(e) => setName(e.target.value)}
          />
        </FormField>
        <FormField label="Kode" htmlFor="pm-code" required helperText={PAYMENT_METHOD_CODE_HINT}>
          <Input
            id="pm-code"
            value={code}
            disabled={isPending}
            className="font-mono"
            onChange={(e) => setCode(e.target.value)}
          />
        </FormField>
        <ActiveStatusField
          label="Metode aktif"
          description="Tampilkan metode pembayaran ini di kasir."
          checked={isActive}
          disabled={isPending}
          onCheckedChange={setIsActive}
        />
      </form>
    </FormDrawer>
  )
}

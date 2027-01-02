import type { PerfumeDTO } from '@babehwash-laundry-beta/shared/contracts'
import { createFileRoute } from '@tanstack/react-router'
import { PlusIcon, SearchIcon, SparklesIcon } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { RequireRole } from '@/components/auth/access'
import { ActiveStatusField, ActiveStatusToggle } from '@/components/master/active-status'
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
import { EmptyState, ErrorState, ResponsiveListSkeleton } from '@/components/ui/states'
import { TableCell, TableHead, TableRow } from '@/components/ui/table'
import { TruncatedText } from '@/components/ui/tooltip'
import {
  useCreatePerfume,
  useDeletePerfume,
  usePerfumeList,
  useUpdatePerfume,
} from '@/hooks/api/useMasterData'
import { formatCurrency, parseCurrencyInput } from '@/lib/format'
import { useAppProfile } from '@/lib/use-app-profile'
import { ApiClientRequestError } from '@/services/http'

export const Route = createFileRoute('/_app/master/perfumes')({
  head: () => ({ meta: [{ title: 'Parfum · Babehwash Laundry' }] }),
  component: MasterPerfumesPage,
})

function MasterPerfumesPage() {
  const { role, me } = useAppProfile()
  const organizationId = me.activeOrganizationId
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [editing, setEditing] = useState<PerfumeDTO | null>(null)
  const [removing, setRemoving] = useState<PerfumeDTO | null>(null)
  const [togglingId, setTogglingId] = useState<string | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim())
      setPage(1)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  const listQuery = usePerfumeList({
    organizationId,
    page,
    pageSize,
    search: search || undefined,
  })
  const updatePerfume = useUpdatePerfume()
  const deletePerfume = useDeletePerfume()
  const items = listQuery.data?.items ?? []
  const total = listQuery.data?.total ?? 0

  async function toggleActive(item: PerfumeDTO, next: boolean) {
    setTogglingId(item.id)
    try {
      await updatePerfume.mutateAsync({
        params: { perfumeId: item.id, organizationId },
        body: { isActive: next },
      })
    } catch {
      // Error toast is handled by useUpdatePerfume.
    } finally {
      setTogglingId(null)
    }
  }

  let content
  if (listQuery.isPending) {
    content = <ResponsiveListSkeleton rows={5} columns={4} ariaLabel="Memuat daftar parfum" />
  } else if (listQuery.isError) {
    content = (
      <ErrorState
        description={
          listQuery.error instanceof Error ? listQuery.error.message : 'Daftar parfum gagal dimuat.'
        }
        onRetry={() => void listQuery.refetch()}
      />
    )
  } else if (items.length === 0) {
    content = (
      <EmptyState
        icon={search ? SearchIcon : SparklesIcon}
        title={search ? 'Tidak ada parfum yang cocok' : 'Belum ada parfum'}
        description={
          search ? 'Ubah kata kunci pencarian.' : 'Tambahkan opsi parfum dan biaya tambahan.'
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
            <TableHead>Parfum</TableHead>
            <TableHead>Biaya tambahan</TableHead>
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
            <TableCell className="tabular-nums">{formatCurrency(item.extraPrice)}</TableCell>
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
                <p className="mt-1 text-sm tabular-nums">{formatCurrency(item.extraPrice)}</p>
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
          itemLabel: 'parfum',
          ariaLabel: 'Paginasi parfum',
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
        <PageHeader title="Parfum" description="Daftar parfum dan biaya tambahan.">
          <Button type="button" disabled={!organizationId} onClick={() => setIsCreateOpen(true)}>
            <PlusIcon className="size-4" aria-hidden="true" />
            Tambah parfum
          </Button>
        </PageHeader>
        <MasterNav />
        <SearchInput
          value={searchInput}
          placeholder="Cari nama atau kode parfum"
          aria-label="Cari parfum"
          onChange={(event) => setSearchInput(event.target.value)}
        />
        {content}
      </div>

      <PerfumeFormDialog
        open={isCreateOpen}
        mode="create"
        organizationId={organizationId}
        onOpenChange={setIsCreateOpen}
      />
      <PerfumeFormDialog
        open={editing !== null}
        mode="edit"
        organizationId={organizationId}
        perfume={editing}
        onOpenChange={(open) => {
          if (!open) setEditing(null)
        }}
      />
      <ConfirmDeleteDialog
        open={removing !== null}
        loading={deletePerfume.isPending}
        title="Hapus parfum?"
        itemName={removing?.name ?? 'Parfum'}
        impactText="akan dihapus dari daftar master."
        confirmLabel="Hapus parfum"
        onOpenChange={(open) => {
          if (!open && !deletePerfume.isPending) setRemoving(null)
        }}
        onConfirm={async () => {
          if (!removing) return
          await deletePerfume.mutateAsync({ perfumeId: removing.id, organizationId })
          setRemoving(null)
        }}
      />
    </RequireRole>
  )
}

function initialPerfumeForm(perfume: PerfumeDTO | null) {
  return {
    name: perfume?.name ?? '',
    code: perfume?.code ?? '',
    extraPrice: String(perfume?.extraPrice ?? 0),
    isActive: perfume?.isActive ?? true,
  }
}

function PerfumeFormDialog({
  open,
  mode,
  organizationId,
  perfume = null,
  onOpenChange,
}: {
  open: boolean
  mode: 'create' | 'edit'
  organizationId: string | null
  perfume?: PerfumeDTO | null
  onOpenChange: (open: boolean) => void
}) {
  const createPerfume = useCreatePerfume()
  const updatePerfume = useUpdatePerfume()
  const [form, setForm] = useState(() => initialPerfumeForm(perfume))
  const { name, code, extraPrice, isActive } = form
  const setName = (value: string) => setForm((prev) => ({ ...prev, name: value }))
  const setCode = (value: string) => setForm((prev) => ({ ...prev, code: value }))
  const setExtraPrice = (value: string) => setForm((prev) => ({ ...prev, extraPrice: value }))
  const setIsActive = (value: boolean) => setForm((prev) => ({ ...prev, isActive: value }))
  const [error, setError] = useState<string | null>(null)
  const resetKey = open ? (mode === 'create' ? 'create' : (perfume?.id ?? 'edit')) : null
  const [prevResetKey, setPrevResetKey] = useState<string | null>(resetKey)
  if (resetKey !== prevResetKey) {
    setPrevResetKey(resetKey)
    if (resetKey !== null) {
      setForm(initialPerfumeForm(perfume))
      setError(null)
    }
  }
  const isPending = createPerfume.isPending || updatePerfume.isPending

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!name.trim() || !code.trim()) {
      setError('Nama dan kode wajib diisi')
      return
    }
    const price = Number(parseCurrencyInput(extraPrice) || '0')
    if (!Number.isFinite(price) || price < 0) {
      setError('Biaya tambahan tidak valid')
      return
    }
    const body = {
      name: name.trim(),
      code: code.trim(),
      extraPrice: price,
      isActive,
    }
    try {
      setError(null)
      if (mode === 'create') {
        await createPerfume.mutateAsync({ params: { organizationId }, body })
      } else if (perfume) {
        await updatePerfume.mutateAsync({
          params: { perfumeId: perfume.id, organizationId },
          body,
        })
      }
      onOpenChange(false)
    } catch (err) {
      setError(err instanceof ApiClientRequestError ? err.message : 'Gagal menyimpan parfum')
    }
  }

  return (
    <FormDrawer
      open={open}
      title={mode === 'create' ? 'Tambah parfum' : `Edit ${perfume?.name ?? 'parfum'}`}
      footer={
        <FormDrawerFooter
          formId="perfume-form"
          submitLabel="Simpan"
          loading={isPending}
          onCancel={() => onOpenChange(false)}
        />
      }
      onOpenChange={onOpenChange}
    >
      <form
        id="perfume-form"
        className="flex flex-col gap-4"
        onSubmit={(event) => void submit(event)}
      >
        <FormErrorAlert message={error} />
        <FormField label="Nama" htmlFor="perfume-name" required>
          <Input
            id="perfume-name"
            value={name}
            disabled={isPending}
            onChange={(e) => setName(e.target.value)}
          />
        </FormField>
        <FormField label="Kode" htmlFor="perfume-code" required>
          <Input
            id="perfume-code"
            value={code}
            disabled={isPending}
            className="font-mono"
            onChange={(e) => setCode(e.target.value)}
          />
        </FormField>
        <FormField label="Biaya tambahan" htmlFor="perfume-price">
          <CurrencyInput
            id="perfume-price"
            value={extraPrice}
            disabled={isPending}
            onValueChange={setExtraPrice}
          />
        </FormField>
        <ActiveStatusField
          label="Parfum aktif"
          description="Tampilkan pilihan parfum ini saat membuat pesanan."
          checked={isActive}
          disabled={isPending}
          onCheckedChange={setIsActive}
        />
      </form>
    </FormDrawer>
  )
}

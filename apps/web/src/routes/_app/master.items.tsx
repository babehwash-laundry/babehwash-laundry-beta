import type { ItemCatalogDTO } from '@babehwash-laundry-beta/shared/contracts'
import { createFileRoute } from '@tanstack/react-router'
import { PlusIcon, SearchIcon, TagsIcon } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { RequireRole } from '@/components/auth/access'
import { ActiveStatusField, ActiveStatusToggle } from '@/components/master/active-status'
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
  useCreateItemCatalog,
  useDeleteItemCatalog,
  useItemCatalogList,
  useUpdateItemCatalog,
} from '@/hooks/api/useMasterData'
import { useAppProfile } from '@/lib/use-app-profile'
import { ApiClientRequestError } from '@/services/http'

export const Route = createFileRoute('/_app/master/items')({
  head: () => ({ meta: [{ title: 'Item · Babehwash Laundry' }] }),
  component: MasterItemsPage,
})

function MasterItemsPage() {
  const { role, me } = useAppProfile()
  const organizationId = me.activeOrganizationId
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [editing, setEditing] = useState<ItemCatalogDTO | null>(null)
  const [removing, setRemoving] = useState<ItemCatalogDTO | null>(null)
  const [togglingId, setTogglingId] = useState<string | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim())
      setPage(1)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  const listQuery = useItemCatalogList({
    organizationId,
    page,
    pageSize,
    search: search || undefined,
  })
  const updateItem = useUpdateItemCatalog()
  const deleteItem = useDeleteItemCatalog()

  async function toggleActive(item: ItemCatalogDTO, nextActive: boolean) {
    setTogglingId(item.id)
    try {
      await updateItem.mutateAsync({
        params: { itemCatalogId: item.id, organizationId },
        body: { isActive: nextActive },
      })
    } catch {
      // Error toast is handled by useUpdateItemCatalog.
    } finally {
      setTogglingId((current) => (current === item.id ? null : current))
    }
  }
  const items = listQuery.data?.items ?? []
  const total = listQuery.data?.total ?? 0

  let content
  if (listQuery.isPending) {
    content = <ResponsiveListSkeleton rows={5} columns={4} ariaLabel="Memuat katalog item" />
  } else if (listQuery.isError) {
    content = (
      <ErrorState
        description={
          listQuery.error instanceof Error ? listQuery.error.message : 'Katalog item gagal dimuat.'
        }
        onRetry={() => void listQuery.refetch()}
      />
    )
  } else if (items.length === 0) {
    content = (
      <EmptyState
        icon={search ? SearchIcon : TagsIcon}
        title={search ? 'Tidak ada item yang cocok' : 'Belum ada item'}
        description={
          search ? 'Ubah kata kunci pencarian.' : 'Tambahkan jenis item pakaian untuk POS.'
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
            <TableHead>Item</TableHead>
            <TableHead>SKU</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Aksi</TableHead>
          </TableRow>
        }
        renderDesktopRow={(item) => (
          <TableRow>
            <TableCell>
              <TruncatedText as="div" text={item.name} className="font-medium" />
              <p className="text-sm text-muted-foreground">
                {item.category?.trim() || 'Tanpa kategori'}
              </p>
            </TableCell>
            <TableCell className="font-mono text-sm tabular-nums">{item.sku}</TableCell>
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
                <p className="mt-1 font-mono text-sm text-muted-foreground tabular-nums">
                  {item.sku}
                </p>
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
          itemLabel: 'item',
          ariaLabel: 'Paginasi item',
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
        <PageHeader title="Item" description="Katalog jenis item pakaian.">
          <Button type="button" disabled={!organizationId} onClick={() => setIsCreateOpen(true)}>
            <PlusIcon className="size-4" aria-hidden="true" />
            Tambah item
          </Button>
        </PageHeader>
        <MasterNav />
        <SearchInput
          value={searchInput}
          placeholder="Cari nama atau SKU"
          aria-label="Cari item"
          onChange={(event) => setSearchInput(event.target.value)}
        />
        {content}
      </div>

      <ItemFormDialog
        open={isCreateOpen}
        mode="create"
        organizationId={organizationId}
        onOpenChange={setIsCreateOpen}
      />
      <ItemFormDialog
        open={editing !== null}
        mode="edit"
        organizationId={organizationId}
        item={editing}
        onOpenChange={(open) => {
          if (!open) setEditing(null)
        }}
      />
      <ConfirmDeleteDialog
        open={removing !== null}
        loading={deleteItem.isPending}
        title="Hapus item?"
        itemName={removing?.name ?? 'Item'}
        impactText="akan dihapus dari katalog."
        confirmLabel="Hapus item"
        onOpenChange={(open) => {
          if (!open && !deleteItem.isPending) setRemoving(null)
        }}
        onConfirm={async () => {
          if (!removing) return
          await deleteItem.mutateAsync({ itemCatalogId: removing.id, organizationId })
          setRemoving(null)
        }}
      />
    </RequireRole>
  )
}

function initialItemForm(item: ItemCatalogDTO | null) {
  return {
    name: item?.name ?? '',
    sku: item?.sku ?? '',
    category: item?.category ?? '',
    isActive: item?.isActive ?? true,
  }
}

function ItemFormDialog({
  open,
  mode,
  organizationId,
  item = null,
  onOpenChange,
}: {
  open: boolean
  mode: 'create' | 'edit'
  organizationId: string | null
  item?: ItemCatalogDTO | null
  onOpenChange: (open: boolean) => void
}) {
  const createItem = useCreateItemCatalog()
  const updateItem = useUpdateItemCatalog()
  const [form, setForm] = useState(() => initialItemForm(item))
  const { name, sku, category, isActive } = form
  const setName = (value: string) => setForm((prev) => ({ ...prev, name: value }))
  const setSku = (value: string) => setForm((prev) => ({ ...prev, sku: value }))
  const setCategory = (value: string) => setForm((prev) => ({ ...prev, category: value }))
  const setIsActive = (value: boolean) => setForm((prev) => ({ ...prev, isActive: value }))
  const [error, setError] = useState<string | null>(null)
  const resetKey = open ? (mode === 'create' ? 'create' : (item?.id ?? 'edit')) : null
  const [prevResetKey, setPrevResetKey] = useState<string | null>(resetKey)
  if (resetKey !== prevResetKey) {
    setPrevResetKey(resetKey)
    if (resetKey !== null) {
      setForm(initialItemForm(item))
      setError(null)
    }
  }
  const isPending = createItem.isPending || updateItem.isPending

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!name.trim() || !sku.trim()) {
      setError('Nama dan SKU wajib diisi')
      return
    }
    const body = {
      name: name.trim(),
      sku: sku.trim(),
      category: category.trim() || null,
      isActive,
    }
    try {
      setError(null)
      if (mode === 'create') {
        await createItem.mutateAsync({ params: { organizationId }, body })
      } else if (item) {
        await updateItem.mutateAsync({
          params: { itemCatalogId: item.id, organizationId },
          body,
        })
      }
      onOpenChange(false)
    } catch (err) {
      setError(err instanceof ApiClientRequestError ? err.message : 'Gagal menyimpan item')
    }
  }

  return (
    <FormDrawer
      open={open}
      title={mode === 'create' ? 'Tambah item' : `Edit ${item?.name ?? 'item'}`}
      footer={
        <FormDrawerFooter
          formId="item-form"
          submitLabel="Simpan"
          loading={isPending}
          onCancel={() => onOpenChange(false)}
        />
      }
      onOpenChange={onOpenChange}
    >
      <form id="item-form" className="flex flex-col gap-4" onSubmit={(event) => void submit(event)}>
        <FormErrorAlert message={error} />
        <FormField label="Nama" htmlFor="item-name" required>
          <Input
            id="item-name"
            value={name}
            disabled={isPending}
            onChange={(e) => setName(e.target.value)}
          />
        </FormField>
        <FormField label="SKU" htmlFor="item-sku" required>
          <Input
            id="item-sku"
            value={sku}
            disabled={isPending}
            className="font-mono"
            onChange={(e) => setSku(e.target.value)}
          />
        </FormField>
        <FormField label="Kategori" htmlFor="item-category">
          <Input
            id="item-category"
            value={category}
            disabled={isPending}
            placeholder="Opsional"
            onChange={(e) => setCategory(e.target.value)}
          />
        </FormField>
        <ActiveStatusField
          label="Item aktif"
          description="Tampilkan item ini saat mencatat pesanan baru."
          checked={isActive}
          disabled={isPending}
          onCheckedChange={setIsActive}
        />
      </form>
    </FormDrawer>
  )
}

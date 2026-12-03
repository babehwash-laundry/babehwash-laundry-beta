import type { CustomerDTO } from '@babehwash-laundry-beta/shared/contracts'
import { PlusIcon, UsersIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { CustomerDetailPanel } from '@/components/customers/CustomerDetailPanel'
import { CustomerFormDialog } from '@/components/customers/CustomerFormDialog'
import { RequireRole } from '@/components/auth/access'
import { PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { DEFAULT_PAGE_SIZE } from '@/components/ui/pagination'
import { ResponsiveDataList } from '@/components/ui/responsive-data-list'
import { RowActionButtons } from '@/components/ui/row-actions'
import { SearchInput } from '@/components/ui/search-input'
import { SimpleSelect, type SelectOption } from '@/components/ui/select'
import { EmptyState, ErrorState, ResponsiveListSkeleton } from '@/components/ui/states'
import { TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { TruncatedText } from '@/components/ui/tooltip'
import { useCustomerList, useDeleteCustomer } from '@/hooks/api/useCustomers'
import { useOutletList } from '@/hooks/api/useOutlets'
import { ConfirmDeleteDialog } from '@/components/ui/dialog'
import { activeOutletId, can } from '@/lib/access'
import { formatShortDate } from '@/lib/format'
import { useAppProfile } from '@/lib/use-app-profile'

/** Customer directory with create/edit, detail history, and soft delete. */
export function CustomersDirectory() {
  const { me, role } = useAppProfile()
  const organizationId = me.activeOrganizationId
  const membershipOutletId = activeOutletId(me)
  const canManage = can(role, 'customers.manage')

  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [outletFilter, setOutletFilter] = useState<'all' | string>(membershipOutletId ?? 'all')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)

  const [formOpen, setFormOpen] = useState(false)
  const [editingCustomer, setEditingCustomer] = useState<CustomerDTO | null>(null)
  const [detailCustomer, setDetailCustomer] = useState<CustomerDTO | null>(null)
  const [removingCustomer, setRemovingCustomer] = useState<CustomerDTO | null>(null)

  const deleteCustomer = useDeleteCustomer()

  const outletsQuery = useOutletList({
    organizationId,
    page: 1,
    pageSize: 100,
    enabled: canManage,
  })

  const listQuery = useCustomerList({
    organizationId,
    page,
    pageSize,
    search: search.trim() || undefined,
    outletId: outletFilter === 'all' ? undefined : outletFilter,
    enabled: canManage,
  })

  const outletOptions = useMemo<SelectOption<'all' | string>[]>(() => {
    const items = outletsQuery.data?.items ?? []
    return [
      { value: 'all', label: 'Semua outlet' },
      ...items.map((outlet) => ({ value: outlet.id, label: outlet.name })),
    ]
  }, [outletsQuery.data?.items])

  const items = listQuery.data?.items ?? []
  const total = listQuery.data?.total ?? 0

  function openCreate() {
    setEditingCustomer(null)
    setFormOpen(true)
  }

  function openEdit(customer: CustomerDTO) {
    setEditingCustomer(customer)
    setFormOpen(true)
  }

  let contentView
  if (listQuery.isPending) {
    contentView = (
      <ResponsiveListSkeleton rows={5} columns={4} ariaLabel="Memuat daftar pelanggan" />
    )
  } else if (listQuery.isError) {
    contentView = (
      <ErrorState description={listQuery.error.message} onRetry={() => void listQuery.refetch()} />
    )
  } else if (items.length === 0) {
    contentView = (
      <EmptyState
        icon={UsersIcon}
        title="Belum ada pelanggan"
        description="Tambahkan pelanggan untuk dipakai di kasir dan riwayat transaksi."
        action={
          <Button type="button" onClick={openCreate}>
            <PlusIcon className="size-4" aria-hidden="true" />
            Tambah pelanggan
          </Button>
        }
      />
    )
  } else {
    contentView = (
      <ResponsiveDataList
        items={items}
        getKey={(customer) => customer.id}
        pagination={{
          page,
          pageSize,
          total,
          itemLabel: 'pelanggan',
          ariaLabel: 'Paginasi pelanggan',
          onPageChange: setPage,
          onPageSizeChange: (next) => {
            setPageSize(next)
            setPage(1)
          },
        }}
        desktopTableHeader={
          <TableHeader>
            <TableRow>
              <TableHead>Nama</TableHead>
              <TableHead>WhatsApp</TableHead>
              <TableHead>Dibuat</TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
        }
        renderDesktopRow={(customer) => (
          <TableRow>
            <TableCell>
              <button
                type="button"
                className="cursor-pointer text-left font-medium underline-offset-4 hover:underline"
                onClick={() => setDetailCustomer(customer)}
              >
                <TruncatedText as="span" text={customer.fullName} />
              </button>
              {customer.address?.trim() ? (
                <p className="text-xs text-muted-foreground">
                  <TruncatedText as="span" text={customer.address} />
                </p>
              ) : null}
            </TableCell>
            <TableCell>
              <TruncatedText as="span" text={customer.whatsappNumber} />
            </TableCell>
            <TableCell>{formatShortDate(customer.createdAt)}</TableCell>
            <TableCell className="text-right">
              <RowActionButtons
                itemName={customer.fullName}
                onEdit={() => openEdit(customer)}
                onDelete={() => setRemovingCustomer(customer)}
              />
            </TableCell>
          </TableRow>
        )}
        renderMobileCard={(customer) => (
          <Card className="space-y-3 p-4">
            <button
              type="button"
              className="w-full cursor-pointer text-left"
              onClick={() => setDetailCustomer(customer)}
            >
              <p className="font-medium">{customer.fullName}</p>
              <p className="text-sm text-muted-foreground">{customer.whatsappNumber}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {formatShortDate(customer.createdAt)}
              </p>
            </button>
            <div className="flex justify-end">
              <RowActionButtons
                itemName={customer.fullName}
                onEdit={() => openEdit(customer)}
                onDelete={() => setRemovingCustomer(customer)}
              />
            </div>
          </Card>
        )}
      />
    )
  }

  return (
    <RequireRole role={role} action="customers.manage">
      <div className="mx-auto flex max-w-6xl flex-col gap-6">
        <PageHeader title="Pelanggan">
          <Button type="button" disabled={!organizationId} onClick={openCreate}>
            <PlusIcon className="size-4" aria-hidden="true" />
            Tambah pelanggan
          </Button>
        </PageHeader>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <form
            className="min-w-0 flex-1"
            onSubmit={(event) => {
              event.preventDefault()
              setPage(1)
              setSearch(searchInput.trim())
            }}
          >
            <SearchInput
              value={searchInput}
              placeholder="Cari nama atau WhatsApp"
              aria-label="Cari pelanggan"
              onChange={(event) => setSearchInput(event.target.value)}
            />
          </form>
          <div className="w-full sm:w-56">
            <SimpleSelect
              ariaLabel="Filter outlet"
              options={outletOptions}
              value={outletFilter}
              onValueChange={(value) => {
                setOutletFilter(value)
                setPage(1)
              }}
            />
          </div>
        </div>

        {contentView}
      </div>

      <CustomerFormDialog
        key={formOpen ? `customer-form-${editingCustomer?.id ?? 'new'}` : 'customer-form-closed'}
        open={formOpen}
        organizationId={organizationId}
        outletId={outletFilter === 'all' ? membershipOutletId : outletFilter}
        customer={editingCustomer}
        onOpenChange={(open) => {
          setFormOpen(open)
          if (!open) setEditingCustomer(null)
        }}
      />

      <CustomerDetailPanel
        open={detailCustomer !== null}
        customer={detailCustomer}
        organizationId={organizationId}
        onOpenChange={(open) => {
          if (!open) setDetailCustomer(null)
        }}
        onEdit={openEdit}
      />

      <ConfirmDeleteDialog
        open={removingCustomer !== null}
        loading={deleteCustomer.isPending}
        title="Hapus pelanggan"
        itemName={removingCustomer?.fullName ?? 'Pelanggan'}
        impactText="akan dihapus dari direktori. Riwayat transaksi tetap tersimpan."
        confirmLabel="Hapus pelanggan"
        onOpenChange={(open) => {
          if (!open) setRemovingCustomer(null)
        }}
        onConfirm={() => {
          if (!removingCustomer) return
          void deleteCustomer
            .mutateAsync({
              customerId: removingCustomer.id,
              organizationId,
            })
            .then(() => setRemovingCustomer(null))
        }}
      />
    </RequireRole>
  )
}

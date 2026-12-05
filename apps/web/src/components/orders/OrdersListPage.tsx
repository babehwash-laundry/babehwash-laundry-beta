import {
  ORDER_STATUS_LIST,
  PAYMENT_STATUS_LIST,
  type OrderStatusDTO,
  type OrderSummaryDTO,
  type PaymentStatusDTO,
} from '@babehwash-laundry-beta/shared/contracts'
import { Link } from '@tanstack/react-router'
import { ReceiptTextIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { ORDER_STATUS_LABEL, PAYMENT_STATUS_LABEL } from '@/components/orders/labels'
import { OrderStatusBadge, PaymentStatusBadge } from '@/components/orders/OrderStatusBadges'
import { VoidApprovalTab } from '@/components/orders/VoidApprovalTab'
import { PageHeader } from '@/components/layout/page-header'
import { Card } from '@/components/ui/card'
import { Money } from '@/components/ui/money'
import { DEFAULT_PAGE_SIZE } from '@/components/ui/pagination'
import { ResponsiveDataList } from '@/components/ui/responsive-data-list'
import { SearchInput } from '@/components/ui/search-input'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { SimpleSelect, type SelectOption } from '@/components/ui/select'
import { EmptyState, ErrorState, ResponsiveListSkeleton } from '@/components/ui/states'
import { TableHead, TableHeader, TableRow, TableCell } from '@/components/ui/table'
import { TruncatedText } from '@/components/ui/tooltip'
import { useOrderList, useOrderSummary } from '@/hooks/api/useOrders'
import { useOutletList } from '@/hooks/api/useOutlets'
import { activeOutletId, can, canApproveVoid } from '@/lib/access'
import { formatShortDate } from '@/lib/format'
import { useAppProfile } from '@/lib/use-app-profile'

type OrdersTab = 'all' | 'void'

const STATUS_FILTER_OPTIONS: readonly SelectOption<'all' | OrderStatusDTO>[] = [
  { value: 'all', label: 'Semua status' },
  ...ORDER_STATUS_LIST.filter((status) => status !== 'void_pending').map((status) => ({
    value: status,
    label: ORDER_STATUS_LABEL[status],
  })),
]

const PAYMENT_FILTER_OPTIONS: readonly SelectOption<'all' | PaymentStatusDTO>[] = [
  { value: 'all', label: 'Semua bayar' },
  ...PAYMENT_STATUS_LIST.map((status) => ({
    value: status,
    label: PAYMENT_STATUS_LABEL[status],
  })),
]

function OrdersAllTab({
  organizationId,
  outletFilter,
  statusFilter,
  paymentFilter,
  search,
}: {
  organizationId: string | null
  outletFilter?: string
  statusFilter?: OrderStatusDTO
  paymentFilter?: PaymentStatusDTO
  search: string
}) {
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)

  const listQuery = useOrderList({
    organizationId,
    page,
    pageSize,
    outletId: outletFilter,
    status: statusFilter,
    paymentStatus: paymentFilter,
    search: search.trim() || undefined,
  })

  const items = listQuery.data?.items ?? []
  const total = listQuery.data?.total ?? 0

  if (listQuery.isPending) {
    return <ResponsiveListSkeleton rows={5} columns={5} ariaLabel="Memuat daftar transaksi" />
  }

  if (listQuery.isError) {
    return (
      <ErrorState description={listQuery.error.message} onRetry={() => void listQuery.refetch()} />
    )
  }

  if (items.length === 0) {
    return (
      <EmptyState
        icon={ReceiptTextIcon}
        title="Belum ada transaksi"
        description="Transaksi dari kasir akan muncul di sini."
      />
    )
  }

  return (
    <ResponsiveDataList
      items={items}
      getKey={(order) => order.id}
      pagination={{
        page,
        pageSize,
        total,
        itemLabel: 'transaksi',
        ariaLabel: 'Paginasi transaksi',
        onPageChange: setPage,
        onPageSizeChange: (next) => {
          setPageSize(next)
          setPage(1)
        },
      }}
      desktopTableHeader={
        <TableHeader>
          <TableRow>
            <TableHead>Nomor</TableHead>
            <TableHead>Pelanggan</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Total</TableHead>
            <TableHead className="text-right">Dibayar</TableHead>
          </TableRow>
        </TableHeader>
      }
      renderDesktopRow={(order) => <OrderDesktopRow order={order} />}
      renderMobileCard={(order) => <OrderMobileCard order={order} />}
    />
  )
}

function OrderDesktopRow({ order }: { order: OrderSummaryDTO }) {
  return (
    <TableRow>
      <TableCell>
        <Link
          to="/orders/$orderId"
          params={{ orderId: order.id }}
          className="cursor-pointer font-mono text-sm font-medium underline-offset-4 hover:underline"
        >
          {order.orderNumber}
        </Link>
        <p className="text-sm text-muted-foreground">{formatShortDate(order.createdAt)}</p>
      </TableCell>
      <TableCell>
        <TruncatedText as="span" text={order.customerName} className="font-medium" />
        <p className="text-sm text-muted-foreground">{order.customerWhatsapp}</p>
      </TableCell>
      <TableCell>
        <div className="flex flex-wrap gap-1.5">
          <OrderStatusBadge status={order.status} />
          <PaymentStatusBadge status={order.paymentStatus} />
        </div>
      </TableCell>
      <TableCell>
        <Money amount={order.total} align="left" />
      </TableCell>
      <TableCell className="text-right">
        <Money amount={order.paidAmount} tone="income" />
      </TableCell>
    </TableRow>
  )
}

function OrderMobileCard({ order }: { order: OrderSummaryDTO }) {
  return (
    <Card className="space-y-3 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Link
            to="/orders/$orderId"
            params={{ orderId: order.id }}
            className="cursor-pointer font-mono text-sm font-semibold underline-offset-4 hover:underline"
          >
            {order.orderNumber}
          </Link>
          <p className="mt-1 text-sm font-medium">{order.customerName}</p>
          <p className="text-sm text-muted-foreground">{formatShortDate(order.createdAt)}</p>
        </div>
        <Money amount={order.total} />
      </div>
      <div className="flex flex-wrap gap-1.5">
        <OrderStatusBadge status={order.status} />
        <PaymentStatusBadge status={order.paymentStatus} />
      </div>
      <div className="flex justify-between text-sm">
        <span className="text-muted-foreground">Dibayar</span>
        <Money amount={order.paidAmount} tone="income" />
      </div>
    </Card>
  )
}

/** Orders directory with optional void-approval tab for owner/admin. */
export function OrdersListPage() {
  const { me, role } = useAppProfile()
  const organizationId = me.activeOrganizationId
  const membershipOutletId = activeOutletId(me)
  const canReadOrders = can(role, 'orders.read')
  const showVoidTab = canApproveVoid(role)

  const [tab, setTab] = useState<OrdersTab>('all')
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatusDTO>('all')
  const [paymentFilter, setPaymentFilter] = useState<'all' | PaymentStatusDTO>('all')
  const [outletFilter, setOutletFilter] = useState<'all' | string>(membershipOutletId ?? 'all')

  const outletsQuery = useOutletList({
    organizationId,
    page: 1,
    pageSize: 100,
    enabled: canReadOrders,
  })

  const summaryQuery = useOrderSummary({
    organizationId,
    outletId: outletFilter === 'all' ? undefined : outletFilter,
    enabled: showVoidTab && canReadOrders,
  })

  const outletOptions = useMemo<SelectOption<'all' | string>[]>(() => {
    const items = outletsQuery.data?.items ?? []
    return [
      { value: 'all', label: 'Semua outlet' },
      ...items.map((outlet) => ({ value: outlet.id, label: outlet.name })),
    ]
  }, [outletsQuery.data?.items])

  const tabOptions = useMemo(() => {
    const base: { value: OrdersTab; label: string; count?: number }[] = [
      { value: 'all', label: 'Semua transaksi' },
    ]
    if (showVoidTab) {
      base.push({
        value: 'void',
        label: 'Pengajuan hapus',
        count: summaryQuery.data?.voidPendingCount,
      })
    }
    return base
  }, [showVoidTab, summaryQuery.data?.voidPendingCount])

  if (!canReadOrders) {
    return null
  }

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <PageHeader title="Transaksi" />

      {showVoidTab ? (
        <SegmentedControl
          ariaLabel="Tab transaksi"
          variant="tabs"
          fullWidthOnMobile
          value={tab}
          onValueChange={setTab}
          options={tabOptions}
        />
      ) : null}

      {tab === 'all' ? (
        <>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
            <form
              className="min-w-0 flex-1"
              onSubmit={(event) => {
                event.preventDefault()
                setSearch(searchInput.trim())
              }}
            >
              <SearchInput
                value={searchInput}
                placeholder="Cari nomor atau pelanggan"
                aria-label="Cari transaksi"
                onChange={(event) => setSearchInput(event.target.value)}
              />
            </form>
            <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-3 lg:w-xl">
              <SimpleSelect
                ariaLabel="Filter outlet"
                options={outletOptions}
                value={outletFilter}
                onValueChange={(value) => setOutletFilter(value)}
              />
              <SimpleSelect
                ariaLabel="Filter status"
                options={STATUS_FILTER_OPTIONS}
                value={statusFilter}
                onValueChange={setStatusFilter}
              />
              <SimpleSelect
                ariaLabel="Filter pembayaran"
                options={PAYMENT_FILTER_OPTIONS}
                value={paymentFilter}
                onValueChange={setPaymentFilter}
              />
            </div>
          </div>

          <OrdersAllTab
            key={[outletFilter, statusFilter, paymentFilter, search].join('|')}
            organizationId={organizationId}
            outletFilter={outletFilter === 'all' ? undefined : outletFilter}
            statusFilter={statusFilter === 'all' ? undefined : statusFilter}
            paymentFilter={paymentFilter === 'all' ? undefined : paymentFilter}
            search={search}
          />
        </>
      ) : (
        <VoidApprovalTab
          organizationId={organizationId}
          outletId={outletFilter === 'all' ? undefined : outletFilter}
          enabled={showVoidTab && tab === 'void'}
        />
      )}
    </div>
  )
}

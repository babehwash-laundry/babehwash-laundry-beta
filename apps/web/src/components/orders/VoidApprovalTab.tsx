import { Link } from '@tanstack/react-router'
import { CheckIcon, InboxIcon, XIcon } from 'lucide-react'
import { OrderStatusBadge, PaymentStatusBadge } from '@/components/orders/OrderStatusBadges'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Money } from '@/components/ui/money'
import { DEFAULT_PAGE_SIZE } from '@/components/ui/pagination'
import { ResponsiveDataList } from '@/components/ui/responsive-data-list'
import { EmptyState, ErrorState, ResponsiveListSkeleton } from '@/components/ui/states'
import { TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { TruncatedText } from '@/components/ui/tooltip'
import {
  useApproveOrderVoid,
  useOrderList,
  useOrderSummary,
  useRejectOrderVoid,
} from '@/hooks/api/useOrders'
import { formatShortDate } from '@/lib/format'
import type { OrderSummaryDTO } from '@babehwash-laundry-beta/shared/contracts'
import { useState } from 'react'

export type VoidApprovalTabProps = {
  organizationId: string | null
  outletId?: string
  enabled: boolean
}

/** Owner/admin queue of void_pending orders with approve/reject actions. */
export function VoidApprovalTab({ organizationId, outletId, enabled }: VoidApprovalTabProps) {
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const approveVoid = useApproveOrderVoid()
  const rejectVoid = useRejectOrderVoid()

  const listQuery = useOrderList({
    organizationId,
    page,
    pageSize,
    outletId,
    status: 'void_pending',
    enabled,
  })
  const summaryQuery = useOrderSummary({
    organizationId,
    outletId,
    enabled,
  })

  const items = listQuery.data?.items ?? []
  const total = listQuery.data?.total ?? 0
  const pendingCount = summaryQuery.data?.voidPendingCount

  async function approveOrderVoid(order: OrderSummaryDTO) {
    await approveVoid.mutateAsync({ orderId: order.id, organizationId })
  }

  async function rejectOrderVoid(order: OrderSummaryDTO) {
    await rejectVoid.mutateAsync({ orderId: order.id, organizationId })
  }

  if (!enabled) return null

  if (listQuery.isPending) {
    return <ResponsiveListSkeleton rows={4} columns={5} ariaLabel="Memuat pengajuan hapus" />
  }

  if (listQuery.isError) {
    return (
      <ErrorState description={listQuery.error.message} onRetry={() => void listQuery.refetch()} />
    )
  }

  if (items.length === 0) {
    return (
      <EmptyState
        icon={InboxIcon}
        title="Tidak ada pengajuan hapus"
        description="Semua transaksi kosong dari antrean persetujuan hapus."
      />
    )
  }

  return (
    <div className="space-y-3">
      {typeof pendingCount === 'number' ? (
        <p className="text-sm text-muted-foreground">
          {pendingCount} transaksi menunggu persetujuan hapus.
        </p>
      ) : null}
      <ResponsiveDataList
        items={items}
        getKey={(order) => order.id}
        pagination={{
          page,
          pageSize,
          total,
          itemLabel: 'pengajuan',
          ariaLabel: 'Paginasi pengajuan hapus',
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
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
        }
        renderDesktopRow={(order) => (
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
              <div className="inline-flex flex-wrap justify-end gap-2">
                <Button
                  type="button"
                  size="sm"
                  loading={approveVoid.isPending}
                  onClick={() => void approveOrderVoid(order)}
                >
                  <CheckIcon className="size-3.5" aria-hidden="true" />
                  Setujui
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  loading={rejectVoid.isPending}
                  onClick={() => void rejectOrderVoid(order)}
                >
                  <XIcon className="size-3.5" aria-hidden="true" />
                  Tolak
                </Button>
              </div>
            </TableCell>
          </TableRow>
        )}
        renderMobileCard={(order) => (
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
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                className="flex-1"
                loading={approveVoid.isPending}
                onClick={() => void approveOrderVoid(order)}
              >
                Setujui
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="flex-1"
                loading={rejectVoid.isPending}
                onClick={() => void rejectOrderVoid(order)}
              >
                Tolak
              </Button>
            </div>
          </Card>
        )}
      />
    </div>
  )
}

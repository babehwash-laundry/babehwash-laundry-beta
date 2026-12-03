import type { CustomerDTO, OrderSummaryDTO } from '@babehwash-laundry-beta/shared/contracts'
import { Link } from '@tanstack/react-router'
import { PencilIcon } from 'lucide-react'
import { useState } from 'react'
import { OrderStatusBadge, PaymentStatusBadge } from '@/components/orders/OrderStatusBadges'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog } from '@/components/ui/dialog'
import { Money } from '@/components/ui/money'
import { DEFAULT_PAGE_SIZE, TablePaginationFooter } from '@/components/ui/pagination'
import { EmptyState, ErrorState, ResponsiveListSkeleton } from '@/components/ui/states'
import { useCustomerOrderList } from '@/hooks/api/useCustomers'
import { formatShortDate } from '@/lib/format'
import { ReceiptTextIcon } from 'lucide-react'

export type CustomerDetailPanelProps = {
  open: boolean
  customer: CustomerDTO | null
  organizationId: string | null
  onOpenChange: (open: boolean) => void
  onEdit: (customer: CustomerDTO) => void
}

function CustomerOrders({
  customerId,
  organizationId,
}: {
  customerId: string
  organizationId: string | null
}) {
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const ordersQuery = useCustomerOrderList({
    organizationId,
    customerId,
    page,
    pageSize,
  })

  if (ordersQuery.isPending) {
    return <ResponsiveListSkeleton rows={3} columns={3} ariaLabel="Memuat riwayat transaksi" />
  }

  if (ordersQuery.isError) {
    return (
      <ErrorState
        description={ordersQuery.error.message}
        onRetry={() => void ordersQuery.refetch()}
      />
    )
  }

  const items = ordersQuery.data?.items ?? []
  const total = ordersQuery.data?.total ?? 0

  if (items.length === 0) {
    return (
      <EmptyState
        icon={ReceiptTextIcon}
        title="Belum ada transaksi"
        description="Riwayat order pelanggan ini masih kosong."
        className="border-0 bg-transparent shadow-none"
      />
    )
  }

  return (
    <div className="space-y-3">
      <ul className="space-y-2">
        {items.map((order: OrderSummaryDTO) => (
          <li
            key={order.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 px-3 py-2.5"
          >
            <div className="min-w-0">
              <Link
                to="/orders/$orderId"
                params={{ orderId: order.id }}
                className="cursor-pointer font-mono text-sm font-medium underline-offset-4 hover:underline"
              >
                {order.orderNumber}
              </Link>
              <p className="text-xs text-muted-foreground">{formatShortDate(order.createdAt)}</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <OrderStatusBadge status={order.status} />
                <PaymentStatusBadge status={order.paymentStatus} />
              </div>
            </div>
            <Money amount={order.total} />
          </li>
        ))}
      </ul>
      <TablePaginationFooter
        page={page}
        pageSize={pageSize}
        total={total}
        itemLabel="transaksi"
        ariaLabel="Paginasi riwayat pelanggan"
        onPageChange={setPage}
        onPageSizeChange={(next) => {
          setPageSize(next)
          setPage(1)
        }}
      />
    </div>
  )
}

/** Side dialog with customer profile and order history. */
export function CustomerDetailPanel({
  open,
  customer,
  organizationId,
  onOpenChange,
  onEdit,
}: CustomerDetailPanelProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={customer?.fullName ?? 'Pelanggan'}
      description={customer?.whatsappNumber}
      className="max-w-2xl"
      footer={
        customer ? (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              onOpenChange(false)
              onEdit(customer)
            }}
          >
            <PencilIcon className="size-4" aria-hidden="true" />
            Edit
          </Button>
        ) : null
      }
    >
      {customer ? (
        <div className="space-y-4">
          <Card className="border-border/70 shadow-none">
            <CardHeader>
              <CardTitle as="h3">Profil</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {customer.address?.trim() ? (
                <p>
                  <span className="text-muted-foreground">Alamat · </span>
                  {customer.address}
                </p>
              ) : (
                <p className="text-muted-foreground">Alamat belum diisi</p>
              )}
              {customer.notes?.trim() ? (
                <p>
                  <span className="text-muted-foreground">Catatan · </span>
                  {customer.notes}
                </p>
              ) : null}
            </CardContent>
          </Card>

          <div className="space-y-2">
            <h3 className="text-sm font-semibold tracking-[-0.01em]">Riwayat transaksi</h3>
            <CustomerOrders customerId={customer.id} organizationId={organizationId} />
          </div>
        </div>
      ) : null}
    </Dialog>
  )
}

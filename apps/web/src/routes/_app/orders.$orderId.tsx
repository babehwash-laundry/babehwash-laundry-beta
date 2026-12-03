import { createFileRoute } from '@tanstack/react-router'
import { RequireRole } from '@/components/auth/access'
import { OrderDetailView } from '@/components/orders/OrderDetailView'
import { ErrorState, ResponsiveListSkeleton } from '@/components/ui/states'
import { useOrderDetail } from '@/hooks/api/useOrders'
import { useAppProfile } from '@/lib/use-app-profile'

export const Route = createFileRoute('/_app/orders/$orderId')({
  head: ({ params }) => ({
    meta: [{ title: `Transaksi ${params.orderId.slice(0, 8)} · Babehwash Laundry Beta` }],
  }),
  component: OrderDetailRoute,
})

function OrderDetailRoute() {
  const { orderId } = Route.useParams()
  const { me, role } = useAppProfile()
  const organizationId = me.activeOrganizationId
  const detailQuery = useOrderDetail({ organizationId, orderId })

  let content
  if (detailQuery.isPending) {
    content = <ResponsiveListSkeleton rows={6} columns={3} ariaLabel="Memuat detail transaksi" />
  } else if (detailQuery.isError) {
    content = (
      <ErrorState
        description={detailQuery.error.message}
        onRetry={() => void detailQuery.refetch()}
      />
    )
  } else if (!detailQuery.data) {
    content = (
      <ErrorState
        title="Transaksi tidak ditemukan"
        description="Periksa nomor order lalu coba lagi."
      />
    )
  } else {
    content = (
      <OrderDetailView order={detailQuery.data} organizationId={organizationId} role={role} />
    )
  }

  return (
    <RequireRole role={role} action="orders.read">
      {content}
    </RequireRole>
  )
}

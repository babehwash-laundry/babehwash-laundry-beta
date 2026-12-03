import { createFileRoute } from '@tanstack/react-router'
import { RequireRole } from '@/components/auth/access'
import { OrdersListPage } from '@/components/orders/OrdersListPage'
import { useAppProfile } from '@/lib/use-app-profile'

export const Route = createFileRoute('/_app/orders/')({
  head: () => ({ meta: [{ title: 'Transaksi · Babehwash Laundry Beta' }] }),
  component: OrdersIndexRoute,
})

function OrdersIndexRoute() {
  const { role } = useAppProfile()
  return (
    <RequireRole role={role} action="orders.read">
      <OrdersListPage />
    </RequireRole>
  )
}

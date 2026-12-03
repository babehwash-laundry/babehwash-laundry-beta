import { createFileRoute, Outlet } from '@tanstack/react-router'

export const Route = createFileRoute('/_app/orders')({
  head: () => ({ meta: [{ title: 'Transaksi · Babehwash Laundry Beta' }] }),
  component: OrdersLayoutRoute,
})

function OrdersLayoutRoute() {
  return <Outlet />
}

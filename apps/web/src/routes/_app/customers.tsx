import { createFileRoute } from '@tanstack/react-router'
import { CustomersDirectory } from '@/components/customers/CustomersDirectory'

export const Route = createFileRoute('/_app/customers')({
  head: () => ({ meta: [{ title: 'Pelanggan · Babehwash Laundry Beta' }] }),
  component: CustomersDirectory,
})

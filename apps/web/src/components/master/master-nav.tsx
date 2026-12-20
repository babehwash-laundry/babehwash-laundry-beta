export type MasterNavItem = {
  to:
    | '/master/outlets'
    | '/master/services'
    | '/master/perfumes'
    | '/master/items'
    | '/master/inventory'
    | '/master/payment-methods'
    | '/master/vouchers'
  label: string
}

export const MASTER_NAV_ITEMS: readonly MasterNavItem[] = [
  { to: '/master/outlets', label: 'Outlet' },
  { to: '/master/services', label: 'Layanan' },
  { to: '/master/perfumes', label: 'Parfum' },
  { to: '/master/items', label: 'Item' },
  { to: '/master/inventory', label: 'Inventori' },
  { to: '/master/payment-methods', label: 'Metode bayar' },
  { to: '/master/vouchers', label: 'Voucher' },
]

/** Master Data links now live in the sidebar group; kept as a no-op for route imports. */
export function MasterNav() {
  return null
}

import { Link, useRouterState } from '@tanstack/react-router'
import { cn } from '@/lib/utils'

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

/** Horizontal master-data section navigation for owner/admin desktop and mobile scroll. */
export function MasterNav() {
  const pathname = useRouterState({ select: (state) => state.location.pathname })

  return (
    <nav
      aria-label="Menu master data"
      className="-mx-1 flex scrollbar-none gap-1 overflow-x-auto px-1 pb-1"
    >
      {MASTER_NAV_ITEMS.map((item) => {
        const active = pathname === item.to || pathname.startsWith(`${item.to}/`)
        return (
          <Link
            key={item.to}
            to={item.to}
            className={cn(
              'inline-flex h-9 shrink-0 cursor-pointer items-center rounded-full px-3.5 text-sm transition-[color,background-color,box-shadow] duration-150',
              active
                ? 'bg-primary text-primary-foreground shadow-[0_1px_2px_0_rgb(15_23_42/0.12)]'
                : 'bg-card text-muted-foreground ring-1 ring-foreground/8 hover:text-foreground',
            )}
          >
            {item.label}
          </Link>
        )
      })}
    </nav>
  )
}

import type { RoleDTO } from '@babehwash-laundry-beta/shared/auth'
import { Link, useRouterState } from '@tanstack/react-router'
import {
  LayoutDashboardIcon,
  PackageIcon,
  QrCodeIcon,
  ReceiptIcon,
  ShoppingCartIcon,
  TruckIcon,
  UsersIcon,
} from 'lucide-react'
import { isNavActive, visibleNav, type NavId } from '@/lib/access'
import { cn } from '@/lib/utils'

const navIconMap: Record<NavId, typeof LayoutDashboardIcon> = {
  dashboard: LayoutDashboardIcon,
  pos: ShoppingCartIcon,
  orders: ReceiptIcon,
  customers: UsersIcon,
  production: PackageIcon,
  deliveries: TruckIcon,
  master: PackageIcon,
  settings: LayoutDashboardIcon,
}

const mobileNavPriority: readonly NavId[] = [
  'dashboard',
  'pos',
  'production',
  'deliveries',
  'orders',
  'customers',
]

export function MobileBottomNav({ role }: { role: RoleDTO | null }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const items = visibleNav(role)
    .filter((item) => mobileNavPriority.includes(item.id))
    .sort((left, right) => mobileNavPriority.indexOf(left.id) - mobileNavPriority.indexOf(right.id))
    .slice(0, 5)

  const showScan = role === 'workshop' || role === 'owner' || role === 'admin'

  return (
    <nav
      aria-label="Navigasi bawah"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <ul className="mx-auto flex max-w-lg items-stretch justify-around gap-1 px-2 pt-1">
        {items.map((item) => {
          const Icon = navIconMap[item.id]
          const active = isNavActive(pathname, item.to)
          const isCenterScan = showScan && item.id === 'production'

          if (isCenterScan) {
            return (
              <li key={item.id} className="relative flex min-w-0 flex-1 justify-center">
                <Link
                  to={item.to as '/'}
                  aria-label="Scan QR produksi"
                  className={cn(
                    'absolute -top-5 flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md',
                    'hover:cursor-pointer active:scale-[0.98]',
                  )}
                >
                  <QrCodeIcon className="size-6" />
                </Link>
                <span className="mt-10 truncate text-center text-sm font-medium text-muted-foreground">
                  Scan
                </span>
              </li>
            )
          }

          return (
            <li key={item.id} className="min-w-0 flex-1">
              <Link
                to={item.to as '/'}
                className={cn(
                  'flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 text-sm font-medium',
                  'hover:cursor-pointer active:scale-[0.98]',
                  active ? 'text-primary' : 'text-muted-foreground',
                )}
              >
                <Icon className="size-5 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

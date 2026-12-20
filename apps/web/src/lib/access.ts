import {
  canApproveVoid,
  canManageMasterData,
  canRunDelivery,
  canRunProduction,
  canSubmitPosOrder,
  isOperationalRole,
  type MeResponseDTO,
  type RoleDTO,
} from '@babehwash-laundry-beta/shared/auth'

export type NavId =
  'dashboard' | 'pos' | 'orders' | 'customers' | 'production' | 'deliveries' | 'master' | 'settings'

export type AppAction =
  | 'dashboard.read'
  | 'pos.use'
  | 'orders.read'
  | 'orders.void_approve'
  | 'customers.manage'
  | 'production.run'
  | 'delivery.run'
  | 'master.manage'
  | 'users.manage'
  | 'audit.read'
  | 'profile.manage'

export type NavItem = {
  id: NavId
  label: string
  to:
    | '/'
    | '/pos'
    | '/orders'
    | '/customers'
    | '/production'
    | '/deliveries'
    | '/master/outlets'
    | '/settings/users'
  action: AppAction
}

export const navItems: readonly NavItem[] = [
  { id: 'dashboard', label: 'Ringkasan', to: '/', action: 'dashboard.read' },
  { id: 'pos', label: 'POS Kasir', to: '/pos', action: 'pos.use' },
  { id: 'orders', label: 'Transaksi', to: '/orders', action: 'orders.read' },
  { id: 'customers', label: 'Pelanggan', to: '/customers', action: 'customers.manage' },
  { id: 'production', label: 'Produksi', to: '/production', action: 'production.run' },
  { id: 'deliveries', label: 'Kurir', to: '/deliveries', action: 'delivery.run' },
  { id: 'master', label: 'Master Data', to: '/master/outlets', action: 'master.manage' },
  { id: 'settings', label: 'Pengaturan', to: '/settings/users', action: 'users.manage' },
]

const roleActions: Record<RoleDTO, readonly AppAction[]> = {
  owner: [
    'dashboard.read',
    'pos.use',
    'orders.read',
    'orders.void_approve',
    'customers.manage',
    'production.run',
    'delivery.run',
    'master.manage',
    'users.manage',
    'audit.read',
    'profile.manage',
  ],
  admin: [
    'dashboard.read',
    'pos.use',
    'orders.read',
    'orders.void_approve',
    'customers.manage',
    'production.run',
    'delivery.run',
    'master.manage',
    'audit.read',
    'profile.manage',
  ],
  cashier: [
    'dashboard.read',
    'pos.use',
    'orders.read',
    'customers.manage',
    'delivery.run',
    'profile.manage',
  ],
  workshop: ['dashboard.read', 'production.run', 'orders.read', 'profile.manage'],
  courier: ['dashboard.read', 'delivery.run', 'orders.read', 'profile.manage'],
  viewer: ['dashboard.read', 'orders.read', 'profile.manage'],
}

export type RouteAccessDTO = 'allow' | 'no-organization' | 'forbidden'

export function activeMembership(me: MeResponseDTO | null | undefined) {
  if (!me?.activeOrganizationId) return null
  return (
    me.memberships.find((membership) => membership.organizationId === me.activeOrganizationId) ??
    null
  )
}

export function activeRole(me: MeResponseDTO | null | undefined): RoleDTO | null {
  return activeMembership(me)?.role ?? null
}

export function activeOutletId(me: MeResponseDTO | null | undefined): string | null {
  return activeMembership(me)?.outletId ?? null
}

export function initials(fullName: string | null | undefined, email: string): string {
  const source = (fullName ?? '').trim()
  if (source.length > 0) {
    const parts = source.split(/\s+/).filter(Boolean)
    return parts
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('')
  }
  return (email.trim()[0] ?? 'U').toUpperCase()
}

export function can(role: RoleDTO | null | undefined, action: AppAction): boolean {
  if (!role) return false
  return roleActions[role].includes(action)
}

export function visibleNav(role: RoleDTO | null | undefined): NavItem[] {
  return navItems.filter((item) => can(role, item.action))
}

export function prefersMobileShell(role: RoleDTO | null | undefined): boolean {
  return isOperationalRole(role)
}

export function isNavActive(pathname: string, to: string): boolean {
  if (to === '/') return pathname === '/'
  return pathname === to || pathname.startsWith(`${to}/`)
}

export function routeAccess(role: RoleDTO | null | undefined, pathname: string): RouteAccessDTO {
  if (!role) return 'no-organization'

  if (pathname.startsWith('/settings/users')) {
    return can(role, 'users.manage') ? 'allow' : 'forbidden'
  }
  if (pathname.startsWith('/settings/audit-logs')) {
    return can(role, 'audit.read') ? 'allow' : 'forbidden'
  }
  if (pathname.startsWith('/master')) {
    return can(role, 'master.manage') ? 'allow' : 'forbidden'
  }
  if (pathname.startsWith('/pos')) {
    return can(role, 'pos.use') ? 'allow' : 'forbidden'
  }
  if (pathname.startsWith('/customers')) {
    return can(role, 'customers.manage') ? 'allow' : 'forbidden'
  }
  if (pathname.startsWith('/production')) {
    return can(role, 'production.run') ? 'allow' : 'forbidden'
  }
  if (pathname.startsWith('/deliveries')) {
    return can(role, 'delivery.run') ? 'allow' : 'forbidden'
  }
  if (pathname.startsWith('/orders')) {
    return can(role, 'orders.read') ? 'allow' : 'forbidden'
  }
  return 'allow'
}

export function roleLabel(role: RoleDTO | null | undefined): string {
  switch (role) {
    case 'owner':
      return 'Owner'
    case 'admin':
      return 'Admin'
    case 'cashier':
      return 'Kasir'
    case 'workshop':
      return 'Workshop'
    case 'courier':
      return 'Kurir'
    case 'viewer':
      return 'Viewer'
    default:
      return 'Tanpa peran'
  }
}

export function pageTitle(pathname: string): string {
  if (pathname === '/') return 'Ringkasan'
  if (pathname.startsWith('/pos')) return 'POS Kasir'
  if (pathname.startsWith('/orders')) return 'Transaksi'
  if (pathname.startsWith('/customers')) return 'Pelanggan'
  if (pathname.startsWith('/production')) return 'Produksi'
  if (pathname.startsWith('/deliveries')) return 'Kurir'
  if (pathname.startsWith('/master/outlets')) return 'Outlet'
  if (pathname.startsWith('/master/services')) return 'Layanan'
  if (pathname.startsWith('/master/perfumes')) return 'Parfum'
  if (pathname.startsWith('/master/items')) return 'Item'
  if (pathname.startsWith('/master/inventory')) return 'Inventori'
  if (pathname.startsWith('/master/payment-methods')) return 'Metode bayar'
  if (pathname.startsWith('/master/vouchers')) return 'Voucher'
  if (pathname.startsWith('/master')) return 'Master Data'
  if (pathname.startsWith('/profile')) return 'Profil'
  if (pathname.startsWith('/settings/users')) return 'Pengguna'
  if (pathname.startsWith('/settings/audit-logs')) return 'Riwayat audit'
  return 'Babehwash Laundry'
}

export { canApproveVoid, canManageMasterData, canRunDelivery, canRunProduction, canSubmitPosOrder }

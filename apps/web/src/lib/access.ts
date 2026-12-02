import type { MeResponseDTO, RoleDTO } from '@babehwash-laundry-beta/shared/auth'

export type NavId = 'dashboard' | 'settings'

export type AppAction = 'dashboard.read' | 'users.manage' | 'audit.read' | 'profile.manage'

export type NavItem = {
  id: NavId
  label: string
  to: '/' | '/settings/users'
  action: AppAction
}

export const navItems: readonly NavItem[] = [
  { id: 'dashboard', label: 'Rangkuman', to: '/', action: 'dashboard.read' },
  { id: 'settings', label: 'Pengaturan', to: '/settings/users', action: 'users.manage' },
]

const roleActions: Record<RoleDTO, readonly AppAction[]> = {
  owner: ['dashboard.read', 'users.manage', 'audit.read', 'profile.manage'],
  admin: ['dashboard.read', 'profile.manage'],
  viewer: ['dashboard.read', 'profile.manage'],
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
  return 'allow'
}

export function roleLabel(role: RoleDTO | null | undefined): string {
  switch (role) {
    case 'owner':
      return 'Owner'
    case 'admin':
      return 'Admin'
    case 'viewer':
      return 'Viewer'
    default:
      return 'Tanpa peran'
  }
}

export function pageTitle(pathname: string): string {
  if (pathname === '/') return 'Rangkuman'
  if (pathname.startsWith('/profile')) return 'Profil'
  if (pathname.startsWith('/settings/users')) return 'Pengguna'
  if (pathname.startsWith('/settings/audit-logs')) return 'Riwayat audit'
  return 'Babehwash Laundry Beta'
}

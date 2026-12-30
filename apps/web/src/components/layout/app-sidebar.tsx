import { useSelector } from '@legendapp/state/react'
import type { MeResponseDTO, RoleDTO } from '@babehwash-laundry-beta/shared/auth'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useRouterState } from '@tanstack/react-router'
import {
  BoxesIcon,
  ChevronsUpDownIcon,
  CreditCardIcon,
  DropletsIcon,
  HistoryIcon,
  LayoutDashboardIcon,
  LogOutIcon,
  MoonIcon,
  PackageIcon,
  ReceiptIcon,
  SettingsIcon,
  ShirtIcon,
  ShoppingCartIcon,
  SparklesIcon,
  StoreIcon,
  SunIcon,
  TicketPercentIcon,
  TruckIcon,
  UserCogIcon,
  UsersIcon,
} from 'lucide-react'
import { useState } from 'react'
import { OrgSwitcher } from '@/components/layout/org-switcher'
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from '@/components/ui/popover'
import { Separator } from '@/components/ui/separator'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar'
import { UserAvatar } from '@/components/ui/user-avatar'
import { can, isNavActive, roleLabel, visibleNav, type AppAction, type NavId } from '@/lib/access'
import { signOut } from '@/lib/auth-client'
import { cn } from '@/lib/utils'
import { profileStore } from '@/stores/profile'
import { uiStore } from '@/stores/ui'

const THEME_STORAGE_KEY = 'babehwash-laundry-beta:theme'

const navIconMap: Record<NavId, typeof LayoutDashboardIcon> = {
  dashboard: LayoutDashboardIcon,
  pos: ShoppingCartIcon,
  orders: ReceiptIcon,
  customers: UsersIcon,
  production: PackageIcon,
  deliveries: TruckIcon,
  master: PackageIcon,
  settings: SettingsIcon,
}

type MasterNavLink = {
  to:
    | '/master/outlets'
    | '/master/services'
    | '/master/perfumes'
    | '/master/items'
    | '/master/inventory'
    | '/master/payment-methods'
    | '/master/vouchers'
  label: string
  icon: typeof StoreIcon
}

const masterNavList: readonly MasterNavLink[] = [
  { to: '/master/outlets', label: 'Outlet', icon: StoreIcon },
  { to: '/master/services', label: 'Layanan', icon: SparklesIcon },
  { to: '/master/perfumes', label: 'Parfum', icon: DropletsIcon },
  { to: '/master/items', label: 'Item', icon: ShirtIcon },
  { to: '/master/inventory', label: 'Inventori', icon: BoxesIcon },
  { to: '/master/payment-methods', label: 'Metode bayar', icon: CreditCardIcon },
  { to: '/master/vouchers', label: 'Voucher', icon: TicketPercentIcon },
]

type SettingsNavLink = {
  to: '/settings/users' | '/settings/audit-logs'
  label: string
  icon: typeof UsersIcon
  action?: AppAction
}

const settingsNavList: readonly SettingsNavLink[] = [
  { to: '/settings/users', label: 'Pengguna', icon: UsersIcon, action: 'users.manage' },
  {
    to: '/settings/audit-logs',
    label: 'Riwayat audit',
    icon: HistoryIcon,
    action: 'audit.read',
  },
]

export function AppSidebar({
  me,
  role,
  hideOnMobile = false,
}: {
  me: MeResponseDTO
  role: RoleDTO | null
  hideOnMobile?: boolean
}) {
  const activePathname = useRouterState({ select: (state) => state.location.pathname })
  const { isMobile: isMobileViewport, setOpenMobile } = useSidebar()

  const mainNavList = visibleNav(role).filter(
    (navEntry) => navEntry.id !== 'settings' && navEntry.id !== 'master',
  )
  const showMasterGroup = can(role, 'master.manage')
  const visibleSettingsNavList = settingsNavList.filter(
    (settingsEntry) => !settingsEntry.action || can(role, settingsEntry.action),
  )

  const hideMobileSidebar = () => {
    if (isMobileViewport) setOpenMobile(false)
  }

  return (
    <Sidebar collapsible="icon" className={cn(hideOnMobile ? 'hidden md:flex' : null)}>
      <SidebarHeader>
        <OrgSwitcher me={me} />
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Utama</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {mainNavList.map((item) => {
                const Icon = navIconMap[item.id]
                const active = isNavActive(activePathname, item.to)
                return (
                  <SidebarMenuItem key={item.id}>
                    <SidebarMenuButton
                      render={
                        <Link
                          // Routes land in Wave 4; keep nav wired ahead of page registration.
                          to={item.to as '/'}
                          onClick={hideMobileSidebar}
                        />
                      }
                      isActive={active}
                      tooltip={item.label}
                    >
                      <Icon className="size-5 shrink-0" />
                      <span className="truncate group-data-[collapsible=icon]:hidden">
                        {item.label}
                      </span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {showMasterGroup ? (
          <SidebarGroup>
            <SidebarGroupLabel>Master Data</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {masterNavList.map((item) => {
                  const Icon = item.icon
                  const active = isNavActive(activePathname, item.to)
                  return (
                    <SidebarMenuItem key={item.to}>
                      <SidebarMenuButton
                        render={<Link to={item.to} onClick={hideMobileSidebar} />}
                        isActive={active}
                        tooltip={item.label}
                      >
                        <Icon className="size-5 shrink-0" />
                        <span className="truncate group-data-[collapsible=icon]:hidden">
                          {item.label}
                        </span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  )
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ) : null}

        {visibleSettingsNavList.length > 0 ? (
          <SidebarGroup>
            <SidebarGroupLabel>Pengaturan</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {visibleSettingsNavList.map((item) => {
                  const Icon = item.icon
                  const active = isNavActive(activePathname, item.to)
                  return (
                    <SidebarMenuItem key={item.to}>
                      <SidebarMenuButton
                        render={<Link to={item.to} onClick={hideMobileSidebar} />}
                        isActive={active}
                        tooltip={item.label}
                      >
                        <Icon className="size-5 shrink-0" />
                        <span className="truncate group-data-[collapsible=icon]:hidden">
                          {item.label}
                        </span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  )
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ) : null}
      </SidebarContent>

      <SidebarFooter>
        <NavUser me={me} role={role} />
      </SidebarFooter>
    </Sidebar>
  )
}

function NavUser({ me, role }: { me: MeResponseDTO; role: RoleDTO | null }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const theme = useSelector(uiStore.theme)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { state, isMobile } = useSidebar()

  const displayName = me.user.fullName?.trim() || me.user.email
  const roleText = roleLabel(role)

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark'
    uiStore.theme.set(next)
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', next === 'dark')
    }
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(THEME_STORAGE_KEY, next)
    }
    setMenuOpen(false)
  }

  const signOutUser = async () => {
    setMenuOpen(false)
    await queryClient.cancelQueries()
    await signOut()
    await navigate({ to: '/login', replace: true })
    profileStore.current.set(null)
    queryClient.clear()
  }

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <Popover open={menuOpen} onOpenChange={setMenuOpen}>
          <PopoverTrigger
            render={
              <SidebarMenuButton
                size="lg"
                className="w-full cursor-pointer data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
              />
            }
          >
            <UserAvatar
              fullName={me.user.fullName}
              email={me.user.email}
              avatarPreset={me.user.avatarPreset}
              avatarUrl={me.user.avatarUrl}
              hasCustomAvatar={me.user.hasCustomAvatar}
              size="sm"
            />
            <div className="grid min-w-0 flex-1 text-left text-sm leading-tight group-data-[collapsible=icon]:hidden">
              <span className="truncate font-semibold">{displayName}</span>
              <span className="truncate text-sm text-muted-foreground">{roleText}</span>
            </div>
            <ChevronsUpDownIcon className="ml-auto size-4 shrink-0 group-data-[collapsible=icon]:hidden" />
          </PopoverTrigger>
          <PopoverContent
            align="end"
            side={isMobile ? 'top' : state === 'collapsed' ? 'right' : 'top'}
            className="w-60 p-2"
          >
            <PopoverHeader className="px-2 py-1.5">
              <PopoverTitle className="truncate text-sm font-semibold">{displayName}</PopoverTitle>
              <PopoverDescription className="truncate text-sm">{me.user.email}</PopoverDescription>
            </PopoverHeader>
            <Separator className="my-1.5" />
            <div className="flex flex-col gap-1">
              <Link
                to="/profile"
                onClick={() => setMenuOpen(false)}
                className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-sm hover:bg-accent"
              >
                <UserCogIcon className="size-4" />
                <span>Edit profil</span>
              </Link>
              <button
                type="button"
                onClick={toggleTheme}
                className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-accent"
              >
                {theme === 'dark' ? (
                  <SunIcon className="size-4" />
                ) : (
                  <MoonIcon className="size-4" />
                )}
                <span>{theme === 'dark' ? 'Mode terang' : 'Mode gelap'}</span>
              </button>
              <Separator className="my-1" />
              <button
                type="button"
                onClick={signOutUser}
                className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-destructive hover:bg-destructive/10"
              >
                <LogOutIcon className="size-4" />
                <span>Keluar</span>
              </button>
            </div>
          </PopoverContent>
        </Popover>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}

import type { MeResponseDTO, RoleDTO } from '@babehwash-laundry-beta/shared/auth'
import { Link, useRouterState } from '@tanstack/react-router'
import { useEffect, type ReactNode } from 'react'
import { AppSidebar } from '@/components/layout/app-sidebar'
import { MobileBottomNav } from '@/components/layout/mobile-bottom-nav'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'
import { Separator } from '@/components/ui/separator'
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar'
import { pageTitle, prefersMobileShell } from '@/lib/access'
import { cn } from '@/lib/utils'
import { uiStore } from '@/stores/ui'

const THEME_STORAGE_KEY = 'babehwash-laundry-beta:theme'

function resolveSubRouteInfo(
  pathname: string,
): { label: string; parentTo: '/' | '/settings/users' | '/master/outlets' } | null {
  if (pathname === '/settings/users' || pathname.startsWith('/settings/users/')) {
    return { label: 'Pengguna', parentTo: '/settings/users' }
  }
  if (pathname === '/settings/audit-logs' || pathname.startsWith('/settings/audit-logs/')) {
    return { label: 'Riwayat audit', parentTo: '/settings/users' }
  }
  if (pathname.startsWith('/master/')) {
    return { label: pageTitle(pathname), parentTo: '/master/outlets' }
  }
  return null
}

export function AppShell({
  me,
  role,
  children,
}: {
  me: MeResponseDTO
  role: RoleDTO | null
  children: ReactNode
}) {
  const activePathname = useRouterState({ select: (state) => state.location.pathname })
  const ssrSidebarOpen = useRouterState({
    select: (state) => {
      for (const match of state.matches ?? []) {
        const val = (match.context as { ssrSidebarOpen?: boolean } | undefined)?.ssrSidebarOpen
        if (typeof val === 'boolean') return val
      }
      return undefined
    },
  })

  useEffect(() => {
    if (typeof window === 'undefined') return
    try {
      const savedTheme = window.localStorage.getItem(THEME_STORAGE_KEY)
      if (savedTheme === 'light' || savedTheme === 'dark') {
        uiStore.theme.set(savedTheme)
      }
    } catch {
      // Ignore storage access errors.
    }
  }, [])

  const sectionTitle = pageTitle(activePathname)
  const subRoute = resolveSubRouteInfo(activePathname)
  const useOperationalMobileShell = prefersMobileShell(role)
  const breadcrumbTrail = subRoute ? (
    <>
      <BreadcrumbItem className="hidden md:inline-flex">
        <BreadcrumbLink
          render={<Link to={subRoute.parentTo as '/'} />}
          className="inline-flex min-h-6 items-center"
        >
          {sectionTitle}
        </BreadcrumbLink>
      </BreadcrumbItem>
      <BreadcrumbSeparator className="hidden md:inline-flex" />
      <BreadcrumbItem className="min-w-0">
        <BreadcrumbPage className="truncate">{subRoute.label}</BreadcrumbPage>
      </BreadcrumbItem>
    </>
  ) : (
    <BreadcrumbItem className="min-w-0">
      <BreadcrumbPage className="truncate">{sectionTitle}</BreadcrumbPage>
    </BreadcrumbItem>
  )

  return (
    <SidebarProvider ssrOpen={ssrSidebarOpen}>
      <AppSidebar me={me} role={role} hideOnMobile={useOperationalMobileShell} />
      <SidebarInset>
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-2 border-b border-border bg-card px-4 transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-14">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <SidebarTrigger
              className={cn('-ml-1', useOperationalMobileShell ? 'hidden md:inline-flex' : null)}
            />
            <Separator
              orientation="vertical"
              className={cn('mr-1 h-4', useOperationalMobileShell ? 'hidden md:block' : null)}
            />
            <Breadcrumb className="min-w-0">
              <BreadcrumbList className="flex-nowrap overflow-hidden">
                <BreadcrumbItem className="hidden sm:inline-flex">
                  <BreadcrumbLink
                    render={<Link to="/" />}
                    className="inline-flex min-h-6 items-center"
                  >
                    Babehwash Laundry
                  </BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator className="hidden sm:inline-flex" />
                {breadcrumbTrail}
              </BreadcrumbList>
            </Breadcrumb>
          </div>
        </header>
        <main
          className={cn(
            'min-w-0 flex-1 overflow-x-hidden p-4 md:p-6',
            useOperationalMobileShell ? 'pb-24 md:pb-6' : 'pb-4 md:pb-6',
          )}
        >
          {children}
        </main>
      </SidebarInset>
      <MobileBottomNav role={role} />
    </SidebarProvider>
  )
}

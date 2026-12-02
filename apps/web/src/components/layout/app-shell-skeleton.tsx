import { useRouterState } from '@tanstack/react-router'
import { Card } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
  SidebarInset,
  SidebarProvider,
} from '@/components/ui/sidebar'
import { Skeleton } from '@/components/ui/skeleton'

const MAIN_NAV_KEYS = ['dashboard'] as const
const SETTINGS_NAV_KEYS = ['users', 'audit-logs'] as const
const ROW_KEYS = ['row-1', 'row-2', 'row-3', 'row-4', 'row-5'] as const
const CARD_KEYS = ['card-1', 'card-2', 'card-3'] as const

function OverviewSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <Skeleton className="h-8 w-44 rounded-lg" />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {CARD_KEYS.map((key) => (
          <Card key={key} className="space-y-3 p-5">
            <Skeleton className="h-4 w-28 rounded-md" />
            <Skeleton className="h-7 w-40 rounded-lg" />
          </Card>
        ))}
      </div>
    </div>
  )
}

function TablePageSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <Skeleton className="h-8 w-44 rounded-lg" />
        <Skeleton className="h-11 w-full rounded-xl md:w-36" />
      </div>
      <Card className="space-y-3 p-4">
        {ROW_KEYS.map((key) => (
          <Skeleton key={key} className="h-11 w-full rounded-xl" />
        ))}
      </Card>
    </div>
  )
}

export function AppShellSkeleton({ initialSidebarOpen = true }: { initialSidebarOpen?: boolean }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const isOverview = pathname === '/'

  return (
    <SidebarProvider defaultOpen={initialSidebarOpen}>
      <Sidebar collapsible="icon">
        <SidebarHeader>
          <div className="flex items-center gap-2.5 px-1.5 py-1.5">
            <Skeleton className="size-9 shrink-0 rounded-xl" />
            <div className="grid flex-1 gap-1.5 group-data-[collapsible=icon]:hidden">
              <Skeleton className="h-4 w-28 rounded-md" />
              <Skeleton className="h-3.5 w-20 rounded-md" />
            </div>
          </div>
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup className="space-y-1.5">
            {MAIN_NAV_KEYS.map((key) => (
              <Skeleton key={key} className="h-9 w-full rounded-xl" />
            ))}
          </SidebarGroup>
          <SidebarGroup className="space-y-1.5">
            {SETTINGS_NAV_KEYS.map((key) => (
              <Skeleton key={key} className="h-9 w-full rounded-xl" />
            ))}
          </SidebarGroup>
        </SidebarContent>
        <SidebarFooter>
          <Skeleton className="h-12 w-full rounded-xl" />
        </SidebarFooter>
      </Sidebar>
      <SidebarInset>
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-2 border-b bg-background/95 px-4">
          <Skeleton className="size-8 rounded-lg" />
          <Separator orientation="vertical" className="mr-2 h-4" />
          <Skeleton className="h-4 w-36 rounded-md" />
        </header>
        <main className="min-w-0 flex-1 p-4 md:p-6">
          {isOverview ? <OverviewSkeleton /> : <TablePageSkeleton />}
        </main>
      </SidebarInset>
    </SidebarProvider>
  )
}

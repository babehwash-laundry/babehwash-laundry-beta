import type { RoleDTO } from '@babehwash-laundry-beta/shared/auth'
import { createFileRoute, Link, Navigate } from '@tanstack/react-router'
import {
  AlertTriangleIcon,
  PackageIcon,
  ReceiptIcon,
  ShoppingBagIcon,
  WalletIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { PageHeader } from '@/components/layout/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { ErrorState } from '@/components/ui/states'
import { Money } from '@/components/ui/money'
import { useInventoryItemList } from '@/hooks/api/useInventory'
import { useOrderSummary } from '@/hooks/api/useOrders'
import { activeOutletId, can } from '@/lib/access'
import { useAppProfile } from '@/lib/use-app-profile'

export const Route = createFileRoute('/_app/')({
  head: () => ({
    meta: [{ title: 'Ringkasan · Babehwash Laundry' }],
  }),
  component: OwnerDashboardPage,
})

function operationalHomePath(role: RoleDTO | null): '/pos' | '/production' | '/deliveries' | null {
  if (role === 'cashier') return '/pos'
  if (role === 'workshop') return '/production'
  if (role === 'courier') return '/deliveries'
  return null
}

function OwnerDashboardPage() {
  const { me, role } = useAppProfile()
  const redirectTo = operationalHomePath(role)

  if (redirectTo) {
    return <Navigate to={redirectTo} replace />
  }

  const organizationId = me.activeOrganizationId
  const outletId = activeOutletId(me) ?? undefined
  const canManageMaster = can(role, 'master.manage')

  const {
    data: summary,
    isPending: isSummaryPending,
    isError: isSummaryError,
    refetch: refetchSummary,
  } = useOrderSummary({
    organizationId,
    outletId,
    enabled: Boolean(organizationId),
  })

  const {
    data: inventoryPage,
    isPending: isInventoryPending,
    isError: isInventoryError,
    refetch: refetchInventory,
  } = useInventoryItemList({
    organizationId,
    outletId,
    page: 1,
    pageSize: 100,
    enabled: Boolean(organizationId),
  })

  const lowStockList = (inventoryPage?.items ?? []).filter(
    (item) => item.isActive && item.stockQty <= item.minStockQty,
  )
  const isLoading = isSummaryPending || isInventoryPending
  const isError = isSummaryError || isInventoryError

  let body: ReactNode
  if (isLoading) {
    body = <DashboardSkeleton />
  } else if (isError) {
    body = (
      <ErrorState
        description="Ringkasan operasional gagal dimuat."
        onRetry={() => {
          void refetchSummary()
          void refetchInventory()
        }}
      />
    )
  } else {
    body = (
      <>
        <DashboardKpiGrid summary={summary} lowStockCount={lowStockList.length} />
        <DashboardActionCards
          voidPendingCount={summary?.voidPendingCount ?? 0}
          lowStockList={lowStockList}
          canManageMaster={canManageMaster}
        />
      </>
    )
  }

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <PageHeader title="Ringkasan" description="Ringkasan operasional outlet hari ini." />
      {body}
    </div>
  )
}

type OrderSummaryData = ReturnType<typeof useOrderSummary>['data']
type InventoryItem = NonNullable<ReturnType<typeof useInventoryItemList>['data']>['items'][number]

function DashboardSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-busy="true">
      {Array.from({ length: 4 }, (_, index) => (
        <Card key={index}>
          <CardHeader className="pb-2">
            <Skeleton className="h-4 w-28" />
          </CardHeader>
          <CardContent>
            <Skeleton className="h-8 w-36" />
            <Skeleton className="mt-2 h-3 w-24" />
          </CardContent>
        </Card>
      ))}
    </div>
  )
}

function DashboardKpiGrid({
  summary,
  lowStockCount,
}: {
  summary: OrderSummaryData
  lowStockCount: number
}) {
  const inProductionCount = summary?.inProductionCount ?? 0
  const readyCount = summary?.readyCount ?? 0
  const activeOrderCount = inProductionCount + readyCount
  const voidPendingCount = summary?.voidPendingCount ?? 0

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <KpiCard
        title="Omzet hari ini"
        icon={WalletIcon}
        value={<Money amount={summary?.todayRevenue ?? 0} animated className="text-2xl" />}
        hint={`${summary?.todayOrderCount ?? 0} order hari ini`}
      />
      <KpiCard
        title="Order aktif"
        icon={ShoppingBagIcon}
        value={
          <span className="text-2xl font-semibold tracking-tight text-foreground tabular-nums">
            {activeOrderCount}
          </span>
        }
        hint={`${inProductionCount} produksi · ${readyCount} siap`}
      />
      <KpiCard
        title="Menunggu void"
        icon={ReceiptIcon}
        value={
          <span className="text-2xl font-semibold tracking-tight text-foreground tabular-nums">
            {voidPendingCount}
          </span>
        }
        hint="Perlu persetujuan owner/admin"
        tone={voidPendingCount > 0 ? 'warning' : 'neutral'}
      />
      <KpiCard
        title="Stok menipis"
        icon={PackageIcon}
        value={
          <span className="text-2xl font-semibold tracking-tight text-foreground tabular-nums">
            {lowStockCount}
          </span>
        }
        hint="Bahan di bawah stok minimum"
        tone={lowStockCount > 0 ? 'warning' : 'neutral'}
      />
    </div>
  )
}

function DashboardActionCards({
  voidPendingCount,
  lowStockList,
  canManageMaster,
}: {
  voidPendingCount: number
  lowStockList: InventoryItem[]
  canManageMaster: boolean
}) {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0">
          <CardTitle className="text-base">Persetujuan void</CardTitle>
          {voidPendingCount > 0 ? <Badge variant="due">{voidPendingCount} menunggu</Badge> : null}
        </CardHeader>
        <CardContent className="space-y-3">
          {voidPendingCount === 0 ? (
            <p className="text-sm text-muted-foreground">Tidak ada pengajuan void saat ini.</p>
          ) : (
            <p className="text-sm text-muted-foreground">
              Ada {voidPendingCount} order menunggu persetujuan void. Tinjau di halaman transaksi.
            </p>
          )}
          <Button variant="outline" className="min-h-11" render={<Link to={'/orders' as '/'} />}>
            Buka transaksi
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0">
          <CardTitle className="text-base">Peringatan stok</CardTitle>
          {lowStockList.length > 0 ? <Badge variant="due">{lowStockList.length} item</Badge> : null}
        </CardHeader>
        <CardContent className="space-y-3">
          {lowStockList.length === 0 ? (
            <p className="text-sm text-muted-foreground">Semua stok aktif di atas minimum.</p>
          ) : (
            <ul className="space-y-2">
              {lowStockList.slice(0, 5).map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-xl bg-warning-soft/40 px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">{item.name}</p>
                    <p className="text-sm text-muted-foreground tabular-nums">
                      {item.stockQty} / min {item.minStockQty} {item.unit}
                    </p>
                  </div>
                  <AlertTriangleIcon className="size-4 shrink-0 text-warning" aria-hidden="true" />
                </li>
              ))}
            </ul>
          )}
          {canManageMaster ? (
            <Button variant="outline" className="min-h-11" render={<Link to="/master/inventory" />}>
              Kelola inventori
            </Button>
          ) : null}
        </CardContent>
      </Card>
    </div>
  )
}

function KpiCard({
  title,
  icon: Icon,
  value,
  hint,
  tone = 'neutral',
}: {
  title: string
  icon: typeof WalletIcon
  value: ReactNode
  hint: string
  tone?: 'neutral' | 'warning'
}) {
  return (
    <Card className={tone === 'warning' ? 'ring-1 ring-warning/30' : undefined}>
      <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">{title}</CardTitle>
        <Icon
          className={tone === 'warning' ? 'size-4 text-warning' : 'size-4 text-muted-foreground'}
          aria-hidden="true"
        />
      </CardHeader>
      <CardContent>
        {value}
        <p className="mt-1 text-sm text-muted-foreground">{hint}</p>
      </CardContent>
    </Card>
  )
}

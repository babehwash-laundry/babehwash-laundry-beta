import { canSubmitPosOrder } from '@babehwash-laundry-beta/shared/auth'
import type { DeliveryTaskDTO } from '@babehwash-laundry-beta/shared/contracts'
import { createFileRoute } from '@tanstack/react-router'
import { PlusIcon, TruckIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { RequireRole } from '@/components/auth/access'
import { CompleteDeliverySheet } from '@/components/deliveries/CompleteDeliverySheet'
import { CreateDeliveryDialog } from '@/components/deliveries/CreateDeliveryDialog'
import { DeliveryTaskCard } from '@/components/deliveries/DeliveryTaskCard'
import { PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { DEFAULT_PAGE_SIZE, TablePaginationFooter } from '@/components/ui/pagination'
import { SearchInput } from '@/components/ui/search-input'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { EmptyState, ErrorState, ResponsiveListSkeleton } from '@/components/ui/states'
import { useDeliveryTaskList, useUpdateDeliveryTask } from '@/hooks/api/useDeliveries'
import { activeOutletId } from '@/lib/access'
import { useAppProfile } from '@/lib/use-app-profile'

export const Route = createFileRoute('/_app/deliveries')({
  head: () => ({ meta: [{ title: 'Kurir · Babehwash Laundry Beta' }] }),
  component: DeliveriesPage,
})

type CourierTab = 'jemput' | 'antar' | 'selesai'

const TAB_OPTIONS: ReadonlyArray<{ value: CourierTab; label: string }> = [
  { value: 'jemput', label: 'Jemput' },
  { value: 'antar', label: 'Antar' },
  { value: 'selesai', label: 'Selesai' },
]

function DeliveriesPage() {
  const { me, role } = useAppProfile()
  const organizationId = me.activeOrganizationId
  const outletId = activeOutletId(me) ?? undefined
  const canCreate = canSubmitPosOrder(role)

  const [tab, setTab] = useState<CourierTab>('jemput')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [search, setSearch] = useState('')
  const [startingTaskId, setStartingTaskId] = useState<string | null>(null)
  const [completeTask, setCompleteTask] = useState<DeliveryTaskDTO | null>(null)
  const [createOpen, setCreateOpen] = useState(false)

  const updateTask = useUpdateDeliveryTask()

  const listFilters = useMemo(() => {
    if (tab === 'jemput') return { taskType: 'pickup' as const }
    if (tab === 'antar') return { taskType: 'delivery' as const }
    return { status: 'completed' as const }
  }, [tab])

  const listQuery = useDeliveryTaskList({
    organizationId,
    outletId,
    page,
    pageSize,
    search: search.trim() || undefined,
    courierUserId: role === 'courier' ? me.user.id : undefined,
    ...listFilters,
  })

  const rawItems = listQuery.data?.items ?? []
  const items =
    tab === 'selesai'
      ? rawItems
      : rawItems.filter((task) => task.status !== 'completed' && task.status !== 'cancelled')
  const total = listQuery.data?.total ?? 0

  function changeTab(next: CourierTab) {
    setTab(next)
    setPage(1)
  }

  async function startDeliveryTask(task: DeliveryTaskDTO) {
    setStartingTaskId(task.id)
    try {
      await updateTask.mutateAsync({
        params: { taskId: task.id, organizationId },
        body: { status: 'in_progress' },
      })
    } catch {
      // Toast handled by mutation hook.
    } finally {
      setStartingTaskId(null)
    }
  }

  let listView
  if (listQuery.isLoading) {
    listView = <ResponsiveListSkeleton rows={4} columns={2} ariaLabel="Memuat tugas kurir" />
  } else if (listQuery.isError) {
    listView = (
      <ErrorState
        description={
          listQuery.error instanceof Error
            ? listQuery.error.message
            : 'Tugas kurir tidak bisa dimuat.'
        }
        onRetry={() => void listQuery.refetch()}
      />
    )
  } else if (items.length === 0) {
    const emptyCopy =
      tab === 'selesai'
        ? {
            title: 'Belum ada tugas selesai',
            description: 'Tugas yang sudah diselesaikan akan muncul di sini.',
          }
        : tab === 'jemput'
          ? {
              title: 'Tidak ada jemput aktif',
              description: 'Belum ada tugas jemput yang menunggu atau sedang berjalan.',
            }
          : {
              title: 'Tidak ada antar aktif',
              description: 'Belum ada tugas antar yang menunggu atau sedang berjalan.',
            }

    listView = (
      <EmptyState
        icon={TruckIcon}
        title={emptyCopy.title}
        description={emptyCopy.description}
        action={
          canCreate ? (
            <Button type="button" className="min-h-11" onClick={() => setCreateOpen(true)}>
              <PlusIcon className="size-4" aria-hidden="true" />
              Buat tugas
            </Button>
          ) : undefined
        }
      />
    )
  } else {
    listView = (
      <ul className="flex flex-col gap-3">
        {items.map((task) => (
          <li key={task.id}>
            <DeliveryTaskCard
              task={task}
              starting={startingTaskId === task.id}
              onStart={(next) => void startDeliveryTask(next)}
              onComplete={setCompleteTask}
            />
          </li>
        ))}
      </ul>
    )
  }

  return (
    <RequireRole role={role} action="delivery.run">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 pb-8">
        <PageHeader title="Kurir" description="Kelola jemput, antar, bukti serah-terima, dan COD.">
          {canCreate ? (
            <Button type="button" className="min-h-11" onClick={() => setCreateOpen(true)}>
              <PlusIcon className="size-4" aria-hidden="true" />
              Buat tugas
            </Button>
          ) : null}
        </PageHeader>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <SegmentedControl
            variant="tabs"
            ariaLabel="Filter tugas kurir"
            options={TAB_OPTIONS}
            value={tab}
            fullWidthOnMobile
            onValueChange={changeTab}
          />
          <SearchInput
            value={search}
            placeholder="Cari order atau pelanggan"
            className="min-h-11"
            containerClassName="w-full sm:max-w-64"
            onChange={(event) => {
              setSearch(event.target.value)
              setPage(1)
            }}
          />
        </div>

        <section className="space-y-3" aria-label="Daftar tugas kurir">
          {listView}

          {total > 0 ? (
            <Card className="overflow-hidden">
              <TablePaginationFooter
                page={page}
                pageSize={pageSize}
                total={total}
                itemLabel="tugas"
                onPageChange={setPage}
                onPageSizeChange={(nextSize) => {
                  setPageSize(nextSize)
                  setPage(1)
                }}
              />
            </Card>
          ) : null}
        </section>
      </div>

      <CompleteDeliverySheet
        open={Boolean(completeTask)}
        task={completeTask}
        organizationId={organizationId}
        onOpenChange={(open) => {
          if (!open) setCompleteTask(null)
        }}
      />

      <CreateDeliveryDialog open={createOpen} role={role} onOpenChange={setCreateOpen} />
    </RequireRole>
  )
}

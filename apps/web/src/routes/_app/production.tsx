import type {
  ProductionQueueItemDTO,
  ProductionStageDTO,
} from '@babehwash-laundry-beta/shared/contracts'
import { useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { useCallback, useState } from 'react'
import { RequireRole } from '@/components/auth/access'
import { PageHeader } from '@/components/layout/page-header'
import { ORDER_STATUS_LABEL, orderStatusBadgeVariant } from '@/components/production/labels'
import { ProductionLookupBar } from '@/components/production/ProductionLookupBar'
import { ProductionOrderSheet } from '@/components/production/ProductionOrderSheet'
import { ProductionQueueList } from '@/components/production/ProductionQueueList'
import { ProductionStageChecklist } from '@/components/production/ProductionStageChecklist'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { TablePaginationFooter } from '@/components/ui/pagination'
import { EmptyState, ErrorState, ResponsiveListSkeleton } from '@/components/ui/states'
import {
  productionQueryKeys,
  useCompleteProductionStage,
  useProductionQueue,
} from '@/hooks/api/useProduction'
import { activeOutletId, can } from '@/lib/access'
import { useAppProfile } from '@/lib/use-app-profile'
import { ApiClientRequestError } from '@/services/http'
import { lookupProductionOrder } from '@/services/production/get'

export const Route = createFileRoute('/_app/production')({
  head: () => ({ meta: [{ title: 'Produksi · Babehwash Laundry' }] }),
  component: ProductionPage,
})

const DEFAULT_PAGE_SIZE = 10

function ProductionPage() {
  const { me, role } = useAppProfile()
  const organizationId = me.activeOrganizationId
  const outletId = activeOutletId(me) ?? undefined

  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [lookupKey, setLookupKey] = useState<string | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [completingStage, setCompletingStage] = useState<ProductionStageDTO | null>(null)

  const canAccessProduction = can(role, 'production.run')

  const queueQuery = useProductionQueue({
    organizationId,
    outletId,
    page,
    pageSize,
    enabled: Boolean(organizationId && canAccessProduction),
  })

  const detailQuery = useQuery({
    queryKey: [
      ...productionQueryKeys.lookups(),
      organizationId,
      { qrOrOrderNumber: lookupKey ?? '', outletId, detail: true },
    ],
    enabled: Boolean(organizationId && lookupKey?.trim()),
    queryFn: () =>
      lookupProductionOrder({
        organizationId,
        qrOrOrderNumber: lookupKey!.trim(),
        outletId,
      }),
  })

  const completeStage = useCompleteProductionStage()

  const openLookup = useCallback((qrOrOrderNumber: string) => {
    const value = qrOrOrderNumber.trim()
    if (!value) return
    setLookupKey(value)
    setSheetOpen(true)
  }, [])

  const openQueueItem = useCallback((item: ProductionQueueItemDTO) => {
    setLookupKey(item.orderNumber)
    setSheetOpen(true)
  }, [])

  const changeSheetOpen = useCallback((open: boolean) => {
    setSheetOpen(open)
    if (!open) {
      setCompletingStage(null)
    }
  }, [])

  async function completeProductionStage(input: { stage: ProductionStageDTO; rackCode?: string }) {
    const detail = detailQuery.data
    if (!detail) return
    setCompletingStage(input.stage)
    try {
      await completeStage.mutateAsync({
        body: {
          orderId: detail.orderId,
          stage: input.stage,
          rackCode: input.rackCode,
        },
      })
      await detailQuery.refetch()
    } finally {
      setCompletingStage(null)
    }
  }

  const queueItems = queueQuery.data?.items ?? []
  const queueTotal = queueQuery.data?.total ?? 0
  const detail = detailQuery.data
  const queueErrorMessage =
    queueQuery.error instanceof Error
      ? queueQuery.error.message
      : 'Antrian produksi tidak bisa dimuat.'

  return (
    <RequireRole role={role} action="production.run">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 pb-8">
        <PageHeader
          title="Produksi"
          description="Cari order, scan QR, lalu centang tahapan workshop."
        />

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Cari order</CardTitle>
          </CardHeader>
          <CardContent>
            <ProductionLookupBar onLookup={openLookup} />
          </CardContent>
        </Card>

        <section className="space-y-3">
          <div className="flex items-end justify-between gap-3">
            <h2 className="font-display text-lg font-bold tracking-tight text-foreground">
              Antrian aktif
            </h2>
            {queueTotal > 0 ? (
              <p className="text-sm text-muted-foreground tabular-nums">{queueTotal} order</p>
            ) : null}
          </div>

          <ProductionQueueList
            items={queueItems}
            selectedOrderId={sheetOpen ? detail?.orderId : null}
            isLoading={queueQuery.isLoading}
            isError={queueQuery.isError}
            errorMessage={queueErrorMessage}
            onRetry={() => void queueQuery.refetch()}
            onSelect={openQueueItem}
          />

          {queueTotal > 0 ? (
            <Card className="overflow-hidden">
              <TablePaginationFooter
                page={page}
                pageSize={pageSize}
                total={queueTotal}
                onPageChange={setPage}
                onPageSizeChange={(nextSize) => {
                  setPageSize(nextSize)
                  setPage(1)
                }}
                itemLabel="order"
                ariaLabel="Paginasi antrian produksi"
              />
            </Card>
          ) : null}
        </section>

        <ProductionOrderSheet
          open={sheetOpen}
          onOpenChange={changeSheetOpen}
          title={detail?.orderNumber ?? lookupKey ?? 'Detail produksi'}
          description={formatSheetDescription(detail)}
        >
          <ProductionSheetBody
            detail={detail}
            isLoading={detailQuery.isLoading}
            isError={detailQuery.isError}
            error={detailQuery.error}
            completingStage={completingStage}
            onRetry={() => void detailQuery.refetch()}
            onCompleteStage={(input) => {
              void completeProductionStage(input)
            }}
          />
        </ProductionOrderSheet>
      </div>
    </RequireRole>
  )
}

type ProductionDetail = Awaited<ReturnType<typeof lookupProductionOrder>>

function resolveDetailErrorMessage(error: unknown): string {
  if (error instanceof ApiClientRequestError) return error.message
  if (error instanceof Error) return error.message
  return 'Order produksi tidak ditemukan.'
}

function formatSheetDescription(detail: ProductionDetail | undefined): string {
  if (!detail) return 'Memuat checklist order…'
  const serviceSummary =
    detail.lines
      .map((line) => line.serviceName)
      .filter(Boolean)
      .join(', ') || undefined
  return [detail.customerName, serviceSummary].filter(Boolean).join(' · ')
}

function isChecklistDisabled(status: ProductionDetail['status']): boolean {
  return status === 'voided' || status === 'void_pending' || status === 'completed'
}

function ProductionSheetBody({
  detail,
  isLoading,
  isError,
  error,
  completingStage,
  onRetry,
  onCompleteStage,
}: {
  detail: ProductionDetail | undefined
  isLoading: boolean
  isError: boolean
  error: unknown
  completingStage: ProductionStageDTO | null
  onRetry: () => void
  onCompleteStage: (input: { stage: ProductionStageDTO; rackCode?: string }) => void
}) {
  if (isLoading && !detail) {
    return <ResponsiveListSkeleton rows={4} columns={1} ariaLabel="Memuat checklist produksi" />
  }

  if (isError && !detail) {
    return (
      <ErrorState
        title="Order tidak ditemukan"
        description={resolveDetailErrorMessage(error)}
        onRetry={onRetry}
      />
    )
  }

  if (!detail) {
    return (
      <EmptyState
        title="Belum ada order"
        description="Masukkan nomor order atau pilih dari antrian."
      />
    )
  }

  const totalStages =
    detail.requiredStages.length || detail.completedStages.length + detail.remainingStages.length

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={orderStatusBadgeVariant(detail.status)}>
          {ORDER_STATUS_LABEL[detail.status]}
        </Badge>
        <span className="text-sm text-muted-foreground">
          {detail.completedStages.length}/{totalStages} tahap
        </span>
      </div>

      <ProductionStageChecklist
        orderId={detail.orderId}
        requiredStages={detail.requiredStages}
        completedStages={detail.completedStages}
        stageLogs={detail.stageLogs}
        rackCode={detail.rackCode}
        disabled={isChecklistDisabled(detail.status)}
        completingStage={completingStage}
        onCompleteStage={onCompleteStage}
      />
    </div>
  )
}

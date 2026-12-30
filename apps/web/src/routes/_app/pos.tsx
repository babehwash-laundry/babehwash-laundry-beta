import { createFileRoute } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { RequireRole } from '@/components/auth/access'
import { PageHeader } from '@/components/layout/page-header'
import { computePosTotals, suggestEstimatedReadyAt } from '@/components/pos/calc'
import { CustomerSelectorStep } from '@/components/pos/CustomerSelectorStep'
import { OrderReceiptActionsStep } from '@/components/pos/OrderReceiptActionsStep'
import { PaymentAndItemsStep } from '@/components/pos/PaymentAndItemsStep'
import { ServiceCartStep } from '@/components/pos/ServiceCartStep'
import {
  createEmptyPosDraft,
  POS_STEP_LABEL,
  POS_STEP_ORDER,
  type PosDraft,
  type PosStep,
  type PosSubmittedOrder,
} from '@/components/pos/types'
import { Button } from '@/components/ui/button'
import { FormField } from '@/components/ui/field'
import { SimpleSelect } from '@/components/ui/select'
import { EmptyState, ErrorState, TableSkeleton } from '@/components/ui/states'
import {
  useItemCatalogList,
  usePaymentMethodList,
  usePerfumeList,
  useServiceList,
  useVoucherList,
} from '@/hooks/api/useMasterData'
import { useOrderDetail, useOrderList } from '@/hooks/api/useOrders'
import { useOutletDetail, useOutletList } from '@/hooks/api/useOutlets'
import { activeOutletId } from '@/lib/access'
import { formatShortDate } from '@/lib/format'
import { useAppProfile } from '@/lib/use-app-profile'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/_app/pos')({
  validateSearch: (search: Record<string, unknown>): { id?: string } => ({
    id: typeof search.id === 'string' && search.id.trim() ? search.id.trim() : undefined,
  }),
  head: () => ({ meta: [{ title: 'POS Kasir · Babehwash Laundry' }] }),
  component: PosCashierPage,
})

function PosCashierPage() {
  const { me, role } = useAppProfile()
  const { id: orderSlug } = Route.useSearch()
  const navigate = Route.useNavigate()
  const membershipOutletId = activeOutletId(me)

  return (
    <RequireRole role={role} action="pos.use">
      <PosCashierFlow
        membershipOutletId={membershipOutletId}
        canPickOutlet={role === 'owner' || role === 'admin'}
        orderSlug={orderSlug ?? null}
        onOrderSlugChange={(nextSlug) => {
          void navigate({
            search: nextSlug ? { id: nextSlug } : {},
            replace: true,
          })
        }}
      />
    </RequireRole>
  )
}

type PosOutletMeta = {
  name: string
  address: string | null
  phone: string | null
}

function getOutletMeta(
  outlet:
    | {
        name?: string | null
        address?: string | null
        phone?: string | null
        whatsappNumber?: string | null
      }
    | null
    | undefined,
): PosOutletMeta {
  return {
    name: outlet?.name ?? 'Babehwash Laundry',
    address: outlet?.address ?? null,
    phone: outlet?.phone ?? outlet?.whatsappNumber ?? null,
  }
}

function resolveSubmittedOrder({
  submitted,
  orderSlug,
  restoredOrder,
  outletMeta,
}: {
  submitted: PosSubmittedOrder | null
  orderSlug: string | null
  restoredOrder: PosSubmittedOrder['order'] | null
  outletMeta: PosOutletMeta
}): PosSubmittedOrder | null {
  if (submitted && (!orderSlug || submitted.order.orderNumber === orderSlug)) {
    return submitted
  }
  if (!restoredOrder) return null
  return {
    order: restoredOrder,
    outletName: outletMeta.name,
    outletAddress: outletMeta.address,
    outletPhone: outletMeta.phone,
  }
}

function usePosRestoredOrder(orderSlug: string | null, submitted: PosSubmittedOrder | null) {
  const shouldRestoreOrder = Boolean(orderSlug && submitted?.order.orderNumber !== orderSlug)
  const searchQuery = useOrderList({
    page: 1,
    pageSize: 10,
    search: orderSlug ?? undefined,
    enabled: shouldRestoreOrder,
  })
  const matchedOrderSummary = useMemo(() => {
    if (!orderSlug) return null
    const items = searchQuery.data?.items ?? []
    return items.find((item) => item.orderNumber === orderSlug) ?? null
  }, [orderSlug, searchQuery.data?.items])

  const detailQuery = useOrderDetail({
    orderId: matchedOrderSummary?.id ?? '',
    enabled: shouldRestoreOrder && Boolean(matchedOrderSummary?.id),
  })
  const restoredOrder = shouldRestoreOrder ? (detailQuery.data ?? null) : null
  const outletDetailQuery = useOutletDetail({
    outletId: restoredOrder?.outletId ?? '',
    enabled: Boolean(restoredOrder?.outletId),
  })

  return {
    shouldRestoreOrder,
    restoredOrder,
    restoredOutlet: outletDetailQuery.data ?? null,
    isPending: searchQuery.isPending || Boolean(matchedOrderSummary && detailQuery.isPending),
    isError: searchQuery.isError || detailQuery.isError,
    retry: () => {
      void searchQuery.refetch()
      if (matchedOrderSummary?.id) void detailQuery.refetch()
    },
  }
}

function usePosCatalogAndTotals({
  draft,
  resolvedOutletId,
  outlet,
}: {
  draft: PosDraft
  resolvedOutletId: string | null
  outlet: { taxRateBps?: number; serviceFee?: number } | null
}) {
  const servicesQuery = useServiceList({
    page: 1,
    pageSize: 100,
    outletId: resolvedOutletId ?? undefined,
    enabled: Boolean(resolvedOutletId),
  })
  const perfumesQuery = usePerfumeList({ page: 1, pageSize: 100 })
  const vouchersQuery = useVoucherList({ page: 1, pageSize: 100 })
  const paymentMethodsQuery = usePaymentMethodList({ page: 1, pageSize: 50 })
  const itemCatalogQuery = useItemCatalogList({ page: 1, pageSize: 100 })

  const selectedPerfume = useMemo(
    () => (perfumesQuery.data?.items ?? []).find((item) => item.id === draft.perfumeId) ?? null,
    [draft.perfumeId, perfumesQuery.data?.items],
  )
  const selectedVoucher = useMemo(
    () => (vouchersQuery.data?.items ?? []).find((item) => item.id === draft.voucherId) ?? null,
    [draft.voucherId, vouchersQuery.data?.items],
  )
  const totals = useMemo(
    () =>
      computePosTotals({
        draft,
        perfume: selectedPerfume,
        voucher: selectedVoucher,
        taxRateBps: outlet?.taxRateBps ?? 0,
        serviceFee: outlet?.serviceFee ?? 0,
      }),
    [draft, outlet?.serviceFee, outlet?.taxRateBps, selectedPerfume, selectedVoucher],
  )

  return {
    services: servicesQuery.data?.items ?? [],
    servicesLoading: servicesQuery.isLoading,
    servicesError: servicesQuery.isError,
    retryServices: () => void servicesQuery.refetch(),
    perfumes: perfumesQuery.data?.items ?? [],
    vouchers: vouchersQuery.data?.items ?? [],
    paymentMethods: paymentMethodsQuery.data?.items ?? [],
    itemCatalog: itemCatalogQuery.data?.items ?? [],
    totals,
  }
}

function PosCashierFlow({
  membershipOutletId,
  canPickOutlet,
  orderSlug,
  onOrderSlugChange,
}: {
  membershipOutletId: string | null
  canPickOutlet: boolean
  orderSlug: string | null
  onOrderSlugChange: (orderSlug: string | null) => void
}) {
  const [step, setStep] = useState<PosStep>(() => (orderSlug ? 'receipt' : 'customer'))
  const [draft, setDraft] = useState<PosDraft>(() => createEmptyPosDraft(membershipOutletId))
  const [submitted, setSubmitted] = useState<PosSubmittedOrder | null>(null)
  const [orderDateLabel] = useState(() => formatShortDate(new Date().toISOString().slice(0, 10)))

  const restoration = usePosRestoredOrder(orderSlug, submitted)
  const resolvedOutletId =
    draft.outletId ?? restoration.restoredOrder?.outletId ?? membershipOutletId

  const outletsQuery = useOutletList({
    page: 1,
    pageSize: 50,
    enabled: canPickOutlet,
  })
  const outletDetailQuery = useOutletDetail({
    outletId: resolvedOutletId ?? '',
    enabled: Boolean(resolvedOutletId),
  })
  const outlet = restoration.restoredOrder
    ? (restoration.restoredOutlet ?? outletDetailQuery.data ?? null)
    : (outletDetailQuery.data ?? null)
  const outletMeta = useMemo(() => getOutletMeta(outlet), [outlet])

  const activeSubmitted = useMemo(
    () =>
      resolveSubmittedOrder({
        submitted,
        orderSlug,
        restoredOrder: restoration.restoredOrder,
        outletMeta,
      }),
    [orderSlug, outletMeta, restoration.restoredOrder, submitted],
  )
  const activeStep: PosStep = activeSubmitted || restoration.shouldRestoreOrder ? 'receipt' : step

  const catalog = usePosCatalogAndTotals({
    draft,
    resolvedOutletId,
    outlet,
  })

  const outletOptions = (outletsQuery.data?.items ?? [])
    .filter((item) => item.isActive)
    .map((item) => ({ value: item.id, label: `${item.name} (${item.code})` }))
  const showOutletControls = !activeSubmitted && !restoration.shouldRestoreOrder

  function patchDraft(patch: Partial<PosDraft>) {
    setDraft((prev) => ({ ...prev, ...patch }))
  }

  function resetFlow() {
    setSubmitted(null)
    setDraft(createEmptyPosDraft(resolvedOutletId))
    setStep('customer')
    onOrderSlugChange(null)
  }

  function goTo(next: PosStep) {
    setStep(next)
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 overflow-x-hidden pb-8">
      <PageHeader
        title="POS Kasir"
        description="Alur kasir: pelanggan, layanan, bayar, lalu cetak atau kirim nota."
      />

      {showOutletControls ? (
        <PosOutletControls
          canPickOutlet={canPickOutlet}
          outletOptions={outletOptions}
          resolvedOutletId={resolvedOutletId}
          isLoading={outletsQuery.isLoading}
          onOutletChange={(value) => patchDraft({ outletId: value || null })}
        />
      ) : null}

      <PosStepIndicator activeStep={activeStep} />

      <PosStepContent
        activeStep={activeStep}
        draft={draft}
        totals={catalog.totals}
        resolvedOutletId={resolvedOutletId}
        orderDateLabel={orderDateLabel}
        orderSlug={orderSlug}
        outletMeta={outletMeta}
        activeSubmitted={activeSubmitted}
        restoration={restoration}
        services={catalog.services}
        perfumes={catalog.perfumes}
        vouchers={catalog.vouchers}
        paymentMethods={catalog.paymentMethods}
        itemCatalog={catalog.itemCatalog}
        servicesLoading={catalog.servicesLoading}
        servicesError={catalog.servicesError}
        onRetryServices={catalog.retryServices}
        onPatchDraft={patchDraft}
        onGoTo={goTo}
        onSubmitted={(next) => {
          setSubmitted(next)
          onOrderSlugChange(next.order.orderNumber)
        }}
        onResetFlow={resetFlow}
      />
    </div>
  )
}

function PosOutletControls({
  canPickOutlet,
  outletOptions,
  resolvedOutletId,
  isLoading,
  onOutletChange,
}: {
  canPickOutlet: boolean
  outletOptions: Array<{ value: string; label: string }>
  resolvedOutletId: string | null
  isLoading: boolean
  onOutletChange: (value: string) => void
}) {
  return (
    <>
      {canPickOutlet ? (
        <FormField label="Outlet">
          <SimpleSelect
            options={outletOptions}
            value={resolvedOutletId ?? ''}
            placeholder={isLoading ? 'Memuat outlet…' : 'Pilih outlet'}
            ariaLabel="Outlet aktif"
            triggerClassName="h-11"
            onValueChange={onOutletChange}
          />
        </FormField>
      ) : null}

      {!resolvedOutletId ? (
        <p className="rounded-2xl border border-amber-500/30 bg-amber-50/80 px-4 py-3 text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">
          Pilih outlet terlebih dahulu sebelum membuat order.
        </p>
      ) : null}
    </>
  )
}

function PosStepIndicator({ activeStep }: { activeStep: PosStep }) {
  const currentIndex = POS_STEP_ORDER.indexOf(activeStep)

  return (
    <nav
      aria-label="Langkah POS"
      className="scrollbar-none overflow-x-auto [&::-webkit-scrollbar]:hidden"
    >
      <ol className="flex min-w-0 gap-2">
        {POS_STEP_ORDER.map((item, index) => {
          const active = item === activeStep
          const done = index < currentIndex
          return (
            <li key={item} className="min-w-max flex-1 sm:min-w-0">
              <div
                className={cn(
                  'flex h-11 items-center justify-center rounded-xl border px-3 text-center text-sm font-medium whitespace-nowrap sm:px-2',
                  active && 'border-primary bg-primary/10 text-primary',
                  done && !active && 'border-border bg-muted/60 text-foreground',
                  !active && !done && 'border-border bg-card text-muted-foreground',
                )}
              >
                <span>
                  {index + 1}. {POS_STEP_LABEL[item]}
                </span>
              </div>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

function PosRestoredOrderState({
  orderSlug,
  isPending,
  isError,
  onRetry,
  onResetFlow,
}: {
  orderSlug: string | null
  isPending: boolean
  isError: boolean
  onRetry: () => void
  onResetFlow: () => void
}) {
  if (isPending) {
    return (
      <div className="rounded-2xl border border-border bg-card p-4">
        <TableSkeleton rows={5} />
      </div>
    )
  }

  if (isError) {
    return <ErrorState description="Gagal memuat ulang nota transaksi." onRetry={onRetry} />
  }

  return (
    <div className="space-y-4">
      <EmptyState
        title="Nota tidak ditemukan"
        description={`Order ${orderSlug ?? ''} tidak ditemukan atau sudah tidak tersedia.`}
      />
      <Button type="button" className="h-11 w-full" onClick={onResetFlow}>
        Buat order baru
      </Button>
    </div>
  )
}

type PosStepContentProps = {
  activeStep: PosStep
  draft: PosDraft
  totals: ReturnType<typeof computePosTotals>
  resolvedOutletId: string | null
  orderDateLabel: string
  orderSlug: string | null
  outletMeta: PosOutletMeta
  activeSubmitted: PosSubmittedOrder | null
  restoration: ReturnType<typeof usePosRestoredOrder>
  services: NonNullable<ReturnType<typeof useServiceList>['data']>['items']
  perfumes: NonNullable<ReturnType<typeof usePerfumeList>['data']>['items']
  vouchers: NonNullable<ReturnType<typeof useVoucherList>['data']>['items']
  paymentMethods: NonNullable<ReturnType<typeof usePaymentMethodList>['data']>['items']
  itemCatalog: NonNullable<ReturnType<typeof useItemCatalogList>['data']>['items']
  servicesLoading: boolean
  servicesError: boolean
  onRetryServices: () => void
  onPatchDraft: (patch: Partial<PosDraft>) => void
  onGoTo: (next: PosStep) => void
  onSubmitted: (next: PosSubmittedOrder) => void
  onResetFlow: () => void
}

function PosStepContent({
  activeStep,
  draft,
  totals,
  resolvedOutletId,
  orderDateLabel,
  orderSlug,
  outletMeta,
  activeSubmitted,
  restoration,
  services,
  perfumes,
  vouchers,
  paymentMethods,
  itemCatalog,
  servicesLoading,
  servicesError,
  onRetryServices,
  onPatchDraft,
  onGoTo,
  onSubmitted,
  onResetFlow,
}: PosStepContentProps) {
  if (activeStep === 'customer') {
    return (
      <CustomerSelectorStep
        outletId={resolvedOutletId}
        selected={draft.customer}
        onSelect={(customer) => onPatchDraft({ customer })}
        onContinue={() => {
          if (!resolvedOutletId) return
          onGoTo('cart')
        }}
      />
    )
  }

  if (activeStep === 'cart') {
    return (
      <ServiceCartStep
        draft={draft}
        totals={totals}
        services={services}
        perfumes={perfumes}
        vouchers={vouchers}
        servicesLoading={servicesLoading}
        servicesError={servicesError}
        onRetryServices={onRetryServices}
        orderDateLabel={orderDateLabel}
        onChange={(patch) => {
          if (patch.lines && !patch.estimatedReadyAt && !draft.estimatedReadyAt) {
            onPatchDraft({
              ...patch,
              estimatedReadyAt: suggestEstimatedReadyAt(patch.lines),
            })
            return
          }
          onPatchDraft(patch)
        }}
        onBack={() => onGoTo('customer')}
        onContinue={() => onGoTo('payment')}
      />
    )
  }

  if (activeStep === 'payment') {
    return (
      <PaymentAndItemsStep
        draft={draft}
        totals={totals}
        paymentMethods={paymentMethods}
        itemCatalog={itemCatalog}
        onChange={onPatchDraft}
        onBack={() => onGoTo('cart')}
        onContinue={() => onGoTo('receipt')}
      />
    )
  }

  if (restoration.shouldRestoreOrder && !activeSubmitted) {
    return (
      <PosRestoredOrderState
        orderSlug={orderSlug}
        isPending={restoration.isPending}
        isError={restoration.isError}
        onRetry={restoration.retry}
        onResetFlow={onResetFlow}
      />
    )
  }

  return (
    <OrderReceiptActionsStep
      draft={draft}
      totals={totals}
      outletName={outletMeta.name}
      outletAddress={outletMeta.address}
      outletPhone={outletMeta.phone}
      submitted={activeSubmitted}
      onSubmitted={onSubmitted}
      onBack={() => onGoTo('payment')}
      onNewOrder={onResetFlow}
    />
  )
}

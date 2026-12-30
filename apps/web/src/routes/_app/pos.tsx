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

  const shouldRestoreOrder = Boolean(orderSlug && submitted?.order.orderNumber !== orderSlug)
  const restoredOrderSearchQuery = useOrderList({
    page: 1,
    pageSize: 10,
    search: orderSlug ?? undefined,
    enabled: shouldRestoreOrder,
  })
  const matchedOrderSummary = useMemo(() => {
    if (!orderSlug) return null
    const items = restoredOrderSearchQuery.data?.items ?? []
    return items.find((item) => item.orderNumber === orderSlug) ?? null
  }, [orderSlug, restoredOrderSearchQuery.data?.items])

  const restoredOrderDetailQuery = useOrderDetail({
    orderId: matchedOrderSummary?.id ?? '',
    enabled: shouldRestoreOrder && Boolean(matchedOrderSummary?.id),
  })
  const restoredOrder = shouldRestoreOrder ? (restoredOrderDetailQuery.data ?? null) : null
  const restoredOutletDetailQuery = useOutletDetail({
    outletId: restoredOrder?.outletId ?? '',
    enabled: Boolean(restoredOrder?.outletId),
  })

  const outletsQuery = useOutletList({
    page: 1,
    pageSize: 50,
    enabled: canPickOutlet,
  })
  const outletOptions = (outletsQuery.data?.items ?? [])
    .filter((outlet) => outlet.isActive)
    .map((outlet) => ({ value: outlet.id, label: `${outlet.name} (${outlet.code})` }))

  const resolvedOutletId = draft.outletId ?? restoredOrder?.outletId ?? membershipOutletId
  const outletDetailQuery = useOutletDetail({
    outletId: resolvedOutletId ?? '',
    enabled: Boolean(resolvedOutletId),
  })
  const outlet = restoredOrder
    ? (restoredOutletDetailQuery.data ?? outletDetailQuery.data ?? null)
    : (outletDetailQuery.data ?? null)

  const activeSubmitted: PosSubmittedOrder | null = useMemo(() => {
    if (submitted && (!orderSlug || submitted.order.orderNumber === orderSlug)) {
      return submitted
    }
    if (!restoredOrder) return null
    return {
      order: restoredOrder,
      outletName: outlet?.name ?? 'Babehwash Laundry',
      outletAddress: outlet?.address ?? null,
      outletPhone: outlet?.phone ?? outlet?.whatsappNumber ?? null,
    }
  }, [
    orderSlug,
    outlet?.address,
    outlet?.name,
    outlet?.phone,
    outlet?.whatsappNumber,
    restoredOrder,
    submitted,
  ])

  const activeStep: PosStep = activeSubmitted || shouldRestoreOrder ? 'receipt' : step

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

  const [orderDateLabel] = useState(() => formatShortDate(new Date().toISOString().slice(0, 10)))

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

      {canPickOutlet && !activeSubmitted && !shouldRestoreOrder ? (
        <FormField label="Outlet">
          <SimpleSelect
            options={outletOptions}
            value={resolvedOutletId ?? ''}
            placeholder={outletsQuery.isLoading ? 'Memuat outlet…' : 'Pilih outlet'}
            ariaLabel="Outlet aktif"
            triggerClassName="h-11"
            onValueChange={(value) => {
              patchDraft({ outletId: value || null })
            }}
          />
        </FormField>
      ) : null}

      {!resolvedOutletId && !shouldRestoreOrder && !activeSubmitted ? (
        <p className="rounded-2xl border border-amber-500/30 bg-amber-50/80 px-4 py-3 text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">
          Pilih outlet terlebih dahulu sebelum membuat order.
        </p>
      ) : null}

      <nav aria-label="Langkah POS" className="overflow-x-auto">
        <ol className="flex min-w-0 gap-2">
          {POS_STEP_ORDER.map((item, index) => {
            const active = item === activeStep
            const currentIndex = POS_STEP_ORDER.indexOf(activeStep)
            const done = index < currentIndex
            return (
              <li key={item} className="min-w-0 flex-1">
                <div
                  className={cn(
                    'flex h-11 items-center justify-center rounded-xl border px-2 text-center text-sm font-medium',
                    active && 'border-primary bg-primary/10 text-primary',
                    done && !active && 'border-border bg-muted/60 text-foreground',
                    !active && !done && 'border-border bg-card text-muted-foreground',
                  )}
                >
                  <span className="truncate">
                    {index + 1}. {POS_STEP_LABEL[item]}
                  </span>
                </div>
              </li>
            )
          })}
        </ol>
      </nav>

      {activeStep === 'customer' ? (
        <CustomerSelectorStep
          outletId={resolvedOutletId}
          selected={draft.customer}
          onSelect={(customer) => patchDraft({ customer })}
          onContinue={() => {
            if (!resolvedOutletId) return
            goTo('cart')
          }}
        />
      ) : null}

      {activeStep === 'cart' ? (
        <ServiceCartStep
          draft={draft}
          totals={totals}
          services={servicesQuery.data?.items ?? []}
          perfumes={perfumesQuery.data?.items ?? []}
          vouchers={vouchersQuery.data?.items ?? []}
          servicesLoading={servicesQuery.isLoading}
          servicesError={servicesQuery.isError}
          onRetryServices={() => void servicesQuery.refetch()}
          orderDateLabel={orderDateLabel}
          onChange={(patch) => {
            if (patch.lines && !patch.estimatedReadyAt && !draft.estimatedReadyAt) {
              patchDraft({
                ...patch,
                estimatedReadyAt: suggestEstimatedReadyAt(patch.lines),
              })
              return
            }
            patchDraft(patch)
          }}
          onBack={() => goTo('customer')}
          onContinue={() => goTo('payment')}
        />
      ) : null}

      {activeStep === 'payment' ? (
        <PaymentAndItemsStep
          draft={draft}
          totals={totals}
          paymentMethods={paymentMethodsQuery.data?.items ?? []}
          itemCatalog={itemCatalogQuery.data?.items ?? []}
          onChange={patchDraft}
          onBack={() => goTo('cart')}
          onContinue={() => goTo('receipt')}
        />
      ) : null}

      {activeStep === 'receipt' ? (
        shouldRestoreOrder && !activeSubmitted ? (
          restoredOrderSearchQuery.isPending ||
          (matchedOrderSummary && restoredOrderDetailQuery.isPending) ? (
            <div className="rounded-2xl border border-border bg-card p-4">
              <TableSkeleton rows={5} />
            </div>
          ) : restoredOrderSearchQuery.isError || restoredOrderDetailQuery.isError ? (
            <ErrorState
              description="Gagal memuat ulang nota transaksi."
              onRetry={() => {
                void restoredOrderSearchQuery.refetch()
                if (matchedOrderSummary?.id) void restoredOrderDetailQuery.refetch()
              }}
            />
          ) : (
            <div className="space-y-4">
              <EmptyState
                title="Nota tidak ditemukan"
                description={`Order ${orderSlug ?? ''} tidak ditemukan atau sudah tidak tersedia.`}
              />
              <Button type="button" className="h-11 w-full" onClick={resetFlow}>
                Buat order baru
              </Button>
            </div>
          )
        ) : (
          <OrderReceiptActionsStep
            draft={draft}
            totals={totals}
            outletName={outlet?.name ?? 'Babehwash Laundry'}
            outletAddress={outlet?.address ?? null}
            outletPhone={outlet?.phone ?? outlet?.whatsappNumber ?? null}
            submitted={activeSubmitted}
            onSubmitted={(next) => {
              setSubmitted(next)
              onOrderSlugChange(next.order.orderNumber)
            }}
            onBack={() => goTo('payment')}
            onNewOrder={resetFlow}
          />
        )
      ) : null}
    </div>
  )
}

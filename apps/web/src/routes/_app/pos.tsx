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
import { SimpleSelect } from '@/components/ui/select'
import { FormField } from '@/components/ui/field'
import {
  useItemCatalogList,
  usePaymentMethodList,
  usePerfumeList,
  useServiceList,
  useVoucherList,
} from '@/hooks/api/useMasterData'
import { useOutletDetail, useOutletList } from '@/hooks/api/useOutlets'
import { activeOutletId } from '@/lib/access'
import { formatShortDate } from '@/lib/format'
import { useAppProfile } from '@/lib/use-app-profile'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/_app/pos')({
  head: () => ({ meta: [{ title: 'POS Kasir · Babehwash Laundry' }] }),
  component: PosCashierPage,
})

function PosCashierPage() {
  const { me, role } = useAppProfile()
  const membershipOutletId = activeOutletId(me)

  return (
    <RequireRole role={role} action="pos.use">
      <PosCashierFlow
        membershipOutletId={membershipOutletId}
        canPickOutlet={role === 'owner' || role === 'admin'}
      />
    </RequireRole>
  )
}

function PosCashierFlow({
  membershipOutletId,
  canPickOutlet,
}: {
  membershipOutletId: string | null
  canPickOutlet: boolean
}) {
  const [step, setStep] = useState<PosStep>('customer')
  const [draft, setDraft] = useState<PosDraft>(() => createEmptyPosDraft(membershipOutletId))
  const [submitted, setSubmitted] = useState<PosSubmittedOrder | null>(null)

  const outletsQuery = useOutletList({
    page: 1,
    pageSize: 50,
    enabled: canPickOutlet,
  })
  const outletOptions = (outletsQuery.data?.items ?? [])
    .filter((outlet) => outlet.isActive)
    .map((outlet) => ({ value: outlet.id, label: `${outlet.name} (${outlet.code})` }))

  const resolvedOutletId = draft.outletId ?? membershipOutletId
  const outletDetailQuery = useOutletDetail({
    outletId: resolvedOutletId ?? '',
    enabled: Boolean(resolvedOutletId),
  })
  const outlet = outletDetailQuery.data ?? null

  const servicesQuery = useServiceList({
    page: 1,
    pageSize: 100,
    outletId: resolvedOutletId ?? undefined,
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

      {canPickOutlet ? (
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

      {!resolvedOutletId ? (
        <p className="rounded-2xl border border-amber-500/30 bg-amber-50/80 px-4 py-3 text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">
          Pilih outlet terlebih dahulu sebelum membuat order.
        </p>
      ) : null}

      <nav aria-label="Langkah POS" className="overflow-x-auto">
        <ol className="flex min-w-0 gap-2">
          {POS_STEP_ORDER.map((item, index) => {
            const active = item === step
            const currentIndex = POS_STEP_ORDER.indexOf(step)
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

      {step === 'customer' ? (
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

      {step === 'cart' ? (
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

      {step === 'payment' ? (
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

      {step === 'receipt' ? (
        <OrderReceiptActionsStep
          draft={draft}
          totals={totals}
          outletName={outlet?.name ?? 'Babehwash Laundry'}
          outletAddress={outlet?.address ?? null}
          outletPhone={outlet?.phone ?? outlet?.whatsappNumber ?? null}
          submitted={submitted}
          onSubmitted={setSubmitted}
          onBack={() => goTo('payment')}
          onNewOrder={resetFlow}
        />
      ) : null}
    </div>
  )
}

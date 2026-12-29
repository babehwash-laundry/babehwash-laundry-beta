import type { PerfumeDTO, ServiceDTO, VoucherDTO } from '@babehwash-laundry-beta/shared/contracts'
import { MinusIcon, PlusIcon, Trash2Icon } from 'lucide-react'
import { useMemo, useState } from 'react'
import {
  formatPricingUnit,
  formatVoucherOptionLabel,
  suggestEstimatedReadyAt,
} from '@/components/pos/calc'
import { PosBottomSheet } from '@/components/pos/PosBottomSheet'
import {
  createLocalId,
  type PosCartLine,
  type PosDraft,
  type PosTotals,
} from '@/components/pos/types'
import { Button } from '@/components/ui/button'
import { FormField } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Money } from '@/components/ui/money'
import { SearchInput } from '@/components/ui/search-input'
import { SimpleSelect } from '@/components/ui/select'
import { EmptyState, ErrorState, TableSkeleton } from '@/components/ui/states'
import { Textarea } from '@/components/ui/textarea'
import { formatCurrency, formatShortDate } from '@/lib/format'
import { cn } from '@/lib/utils'

export type ServiceCartStepProps = {
  draft: PosDraft
  totals: PosTotals
  services: readonly ServiceDTO[]
  perfumes: readonly PerfumeDTO[]
  vouchers: readonly VoucherDTO[]
  servicesLoading?: boolean
  servicesError?: boolean
  onRetryServices?: () => void
  orderDateLabel: string
  onChange: (patch: Partial<PosDraft>) => void
  onBack: () => void
  onContinue: () => void
  className?: string
}

function serviceToLine(service: ServiceDTO, quantity = 1): PosCartLine {
  return {
    localId: createLocalId('line'),
    serviceId: service.id,
    serviceName: service.name,
    pricingUnit: service.pricingUnit,
    unitPrice: service.unitPrice,
    quantity: service.pricingUnit === 'flat' ? 1 : quantity,
    estimatedHours: service.estimatedHours,
  }
}

/** Step 2: pick services, set qty/perfume/voucher, review estimate. */
export function ServiceCartStep({
  draft,
  totals,
  services,
  perfumes,
  vouchers,
  servicesLoading,
  servicesError,
  onRetryServices,
  orderDateLabel,
  onChange,
  onBack,
  onContinue,
  className,
}: ServiceCartStepProps) {
  const [serviceSearch, setServiceSearch] = useState('')
  const [summaryOpen, setSummaryOpen] = useState(false)

  const filteredServices = useMemo(() => {
    const q = serviceSearch.trim().toLowerCase()
    const active = services.filter((service) => service.isActive)
    if (!q) return active
    return active.filter(
      (service) => service.name.toLowerCase().includes(q) || service.code.toLowerCase().includes(q),
    )
  }, [serviceSearch, services])

  const perfumeOptions = [
    { value: '', label: 'Tanpa parfum' },
    ...perfumes
      .filter((item) => item.isActive)
      .map((item) => ({
        value: item.id,
        label:
          item.extraPrice > 0 ? `${item.name} (+${formatCurrency(item.extraPrice)})` : item.name,
      })),
  ]

  const voucherOptions = [
    { value: '', label: 'Tanpa voucher' },
    ...vouchers
      .filter((item) => item.isActive)
      .map((item) => ({
        value: item.id,
        label: formatVoucherOptionLabel(item),
      })),
  ]

  function addService(service: ServiceDTO) {
    const existing = draft.lines.find((line) => line.serviceId === service.id)
    let nextLines: PosCartLine[]
    if (existing && service.pricingUnit !== 'flat') {
      nextLines = draft.lines.map((line) =>
        line.localId === existing.localId
          ? { ...line, quantity: Number((line.quantity + 1).toFixed(2)) }
          : line,
      )
    } else if (existing && service.pricingUnit === 'flat') {
      return
    } else {
      nextLines = [...draft.lines, serviceToLine(service)]
    }
    const estimatedReadyAt = draft.estimatedReadyAt || suggestEstimatedReadyAt(nextLines)
    onChange({ lines: nextLines, estimatedReadyAt })
  }

  function updateQuantity(localId: string, quantity: number) {
    const nextLines = draft.lines
      .map((line) => {
        if (line.localId !== localId) return line
        const min = line.pricingUnit === 'flat' ? 1 : 0.01
        return { ...line, quantity: Math.max(min, Number(quantity.toFixed(2))) }
      })
      .filter((line) => line.quantity > 0)
    onChange({
      lines: nextLines,
      estimatedReadyAt: suggestEstimatedReadyAt(nextLines),
    })
  }

  function removeLine(localId: string) {
    const nextLines = draft.lines.filter((line) => line.localId !== localId)
    onChange({
      lines: nextLines,
      estimatedReadyAt: nextLines.length ? suggestEstimatedReadyAt(nextLines) : '',
    })
  }

  const summaryBody = (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 text-sm">
        <div>
          <p className="text-muted-foreground">Tanggal order</p>
          <p className="font-medium tabular-nums">{orderDateLabel}</p>
        </div>
        <div>
          <p className="text-muted-foreground">Estimasi selesai</p>
          <Input
            type="datetime-local"
            value={draft.estimatedReadyAt}
            className="mt-1 h-11 text-base tabular-nums sm:text-sm"
            onChange={(event) => onChange({ estimatedReadyAt: event.target.value })}
          />
        </div>
      </div>

      <FormField label="Parfum">
        <SimpleSelect
          options={perfumeOptions}
          value={draft.perfumeId ?? ''}
          ariaLabel="Parfum"
          triggerClassName="h-11"
          onValueChange={(value) => onChange({ perfumeId: value || null })}
        />
      </FormField>

      <FormField label="Kupon / voucher">
        <SimpleSelect
          options={voucherOptions}
          value={draft.voucherId ?? ''}
          ariaLabel="Voucher"
          triggerClassName="h-11"
          onValueChange={(value) => onChange({ voucherId: value || null })}
        />
        {draft.voucherId && totals.voucherMessage ? (
          <p
            role="status"
            className="mt-1.5 rounded-xl border border-amber-500/30 bg-amber-50/80 px-3 py-2 text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100"
          >
            Voucher belum diterapkan: {totals.voucherMessage}
          </p>
        ) : draft.voucherId && totals.discount > 0 ? (
          <p
            role="status"
            className="mt-1.5 text-sm font-medium text-emerald-700 dark:text-emerald-300"
          >
            Diskon diterapkan: -{formatCurrency(totals.discount)}
          </p>
        ) : null}
      </FormField>

      <FormField label="Catatan">
        <Textarea
          value={draft.notes}
          rows={2}
          placeholder="Catatan order"
          className="min-h-20 text-base sm:text-sm"
          onChange={(event) => onChange({ notes: event.target.value })}
        />
      </FormField>

      <div className="space-y-1.5 rounded-2xl bg-muted/50 px-3.5 py-3 text-sm">
        <div className="flex justify-between gap-3">
          <span className="text-muted-foreground">Subtotal</span>
          <Money amount={totals.subtotal} className="font-medium" />
        </div>
        {totals.discount > 0 || draft.voucherId ? (
          <div className="flex justify-between gap-3">
            <span className="text-muted-foreground">Diskon</span>
            <Money
              amount={totals.discount > 0 ? -totals.discount : 0}
              className={cn(
                'font-medium',
                totals.discount > 0 && 'text-emerald-700 dark:text-emerald-300',
              )}
            />
          </div>
        ) : null}
        {totals.tax > 0 ? (
          <div className="flex justify-between gap-3">
            <span className="text-muted-foreground">Pajak</span>
            <Money amount={totals.tax} className="font-medium" />
          </div>
        ) : null}
        {totals.serviceFee > 0 ? (
          <div className="flex justify-between gap-3">
            <span className="text-muted-foreground">Biaya layanan</span>
            <Money amount={totals.serviceFee} className="font-medium" />
          </div>
        ) : null}
        <div className="flex justify-between gap-3 border-t border-border/70 pt-2">
          <span className="font-medium">Estimasi harga</span>
          <Money amount={totals.total} className="text-base font-semibold" />
        </div>
      </div>
    </div>
  )

  return (
    <div className={cn('flex flex-col gap-4', className)}>
      <SearchInput
        value={serviceSearch}
        placeholder="Cari layanan"
        aria-label="Cari layanan"
        className="h-11 text-base sm:text-sm"
        onChange={(event) => setServiceSearch(event.target.value)}
      />

      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        {servicesLoading ? (
          <TableSkeleton rows={4} className="px-3" />
        ) : servicesError ? (
          <div className="p-4">
            <ErrorState description="Layanan tidak bisa dimuat." onRetry={onRetryServices} />
          </div>
        ) : filteredServices.length === 0 ? (
          <div className="p-4">
            <EmptyState
              title="Belum ada layanan"
              description="Tambahkan layanan aktif di Master Data terlebih dahulu."
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2 p-2 sm:grid-cols-2">
            {filteredServices.map((service) => {
              const inCart = draft.lines.some((line) => line.serviceId === service.id)
              return (
                <button
                  key={service.id}
                  type="button"
                  className={cn(
                    'flex min-h-18 cursor-pointer flex-col items-start gap-1 rounded-xl border border-border bg-background px-3.5 py-3 text-left transition-colors hover:border-foreground/30 active:scale-[0.99]',
                    inCart && 'border-primary/40 bg-primary/5',
                  )}
                  onClick={() => addService(service)}
                >
                  <span className="font-medium text-foreground">{service.name}</span>
                  <span className="text-sm text-muted-foreground">
                    {formatCurrency(service.unitPrice)}
                    <span className="tabular-nums">
                      {' '}
                      / {formatPricingUnit(service.pricingUnit)}
                    </span>
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </div>

      <section className="space-y-2">
        <h2 className="font-display text-base font-bold tracking-tight">Keranjang</h2>
        {draft.lines.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
            Pilih layanan untuk mengisi keranjang.
          </p>
        ) : (
          <ul className="space-y-2">
            {draft.lines.map((line) => (
              <li
                key={line.localId}
                className="rounded-2xl border border-border bg-card px-3.5 py-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium">{line.serviceName}</p>
                    <p className="text-sm text-muted-foreground tabular-nums">
                      {formatCurrency(line.unitPrice)} / {formatPricingUnit(line.pricingUnit)}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-11 shrink-0 text-destructive"
                    aria-label={`Hapus ${line.serviceName}`}
                    onClick={() => removeLine(line.localId)}
                  >
                    <Trash2Icon className="size-4" aria-hidden="true" />
                  </Button>
                </div>
                <div className="mt-3 flex items-center justify-between gap-3">
                  <div className="inline-flex items-center gap-1 rounded-xl border border-border bg-background p-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-10"
                      aria-label="Kurangi kuantitas"
                      disabled={line.pricingUnit === 'flat'}
                      onClick={() =>
                        updateQuantity(
                          line.localId,
                          line.pricingUnit === 'kg'
                            ? Math.max(0.01, line.quantity - 0.5)
                            : line.quantity - 1,
                        )
                      }
                    >
                      <MinusIcon className="size-4" aria-hidden="true" />
                    </Button>
                    <Input
                      type="number"
                      inputMode="decimal"
                      min={line.pricingUnit === 'flat' ? 1 : 0.01}
                      step={line.pricingUnit === 'kg' ? 0.1 : 1}
                      value={line.quantity}
                      disabled={line.pricingUnit === 'flat'}
                      className="h-10 w-20 border-0 bg-transparent text-center tabular-nums shadow-none focus-visible:ring-0"
                      aria-label={`Kuantitas ${line.serviceName}`}
                      onChange={(event) =>
                        updateQuantity(line.localId, Number(event.target.value) || 0)
                      }
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-10"
                      aria-label="Tambah kuantitas"
                      disabled={line.pricingUnit === 'flat'}
                      onClick={() =>
                        updateQuantity(
                          line.localId,
                          line.pricingUnit === 'kg' ? line.quantity + 0.5 : line.quantity + 1,
                        )
                      }
                    >
                      <PlusIcon className="size-4" aria-hidden="true" />
                    </Button>
                  </div>
                  <Money
                    amount={Math.round(line.quantity * line.unitPrice)}
                    className="text-base font-semibold"
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="hidden space-y-3 md:block">{summaryBody}</div>

      <div className="sticky bottom-0 z-10 -mx-1 space-y-2 border-t border-border/60 bg-background/95 px-1 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur">
        <button
          type="button"
          className="flex h-12 w-full cursor-pointer items-center justify-between rounded-2xl border border-border bg-card px-4 text-left shadow-xs md:hidden"
          onClick={() => setSummaryOpen(true)}
        >
          <span className="text-sm text-muted-foreground">
            Estimasi ·{' '}
            {draft.estimatedReadyAt ? formatShortDate(draft.estimatedReadyAt.slice(0, 10)) : '—'}
          </span>
          <Money amount={totals.total} className="font-semibold" />
        </button>
        <div className="grid grid-cols-2 gap-2">
          <Button type="button" variant="outline" className="h-11" onClick={onBack}>
            Kembali
          </Button>
          <Button
            type="button"
            className="h-11"
            disabled={draft.lines.length === 0}
            onClick={onContinue}
          >
            Lanjut bayar
          </Button>
        </div>
      </div>

      <PosBottomSheet
        open={summaryOpen}
        title="Ringkasan keranjang"
        onOpenChange={setSummaryOpen}
        footer={
          <Button type="button" className="h-11 w-full" onClick={() => setSummaryOpen(false)}>
            Tutup ringkasan
          </Button>
        }
      >
        {summaryBody}
      </PosBottomSheet>
    </div>
  )
}

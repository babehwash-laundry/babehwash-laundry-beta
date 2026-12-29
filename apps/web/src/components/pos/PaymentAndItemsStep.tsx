import type { ItemCatalogDTO, PaymentMethodDTO } from '@babehwash-laundry-beta/shared/contracts'
import {
  BanknoteIcon,
  CameraIcon,
  PlusIcon,
  QrCodeIcon,
  Trash2Icon,
  WalletCardsIcon,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { compressPosProofImage } from '@/components/pos/compress-image'
import { fulfillmentLabel, paymentTimingLabel } from '@/components/pos/calc'
import { PosBottomSheet } from '@/components/pos/PosBottomSheet'
import {
  createLocalId,
  type PosDraft,
  type PosGarmentItem,
  type PosTotals,
} from '@/components/pos/types'
import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentDescription,
  AttachmentMedia,
  AttachmentTitle,
} from '@/components/ui/attachment'
import { Button } from '@/components/ui/button'
import { CurrencyInput } from '@/components/ui/currency-input'
import { FormErrorAlert, FormField } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Money } from '@/components/ui/money'
import { RadioCardGroup } from '@/components/ui/radio-card-group'
import { SimpleSelect } from '@/components/ui/select'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Textarea } from '@/components/ui/textarea'
import { parseCurrencyInput } from '@/lib/format'
import { cn } from '@/lib/utils'
import { toast } from '@/stores/toast'

const PAYMENT_TIMING_OPTIONS = [
  {
    value: 'pay_now' as const,
    label: 'Lunas',
    description: 'Bayar penuh sekarang',
    icon: BanknoteIcon,
    iconClassName: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
    activeClassName:
      'has-data-checked:border-emerald-500/50 has-data-checked:bg-emerald-50/70 dark:has-data-checked:bg-emerald-950/40',
  },
  {
    value: 'pay_later' as const,
    label: 'Bayar saat ambil',
    description: 'Pelunasan saat pengambilan',
    icon: WalletCardsIcon,
    iconClassName: 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300',
    activeClassName:
      'has-data-checked:border-sky-500/50 has-data-checked:bg-sky-50/70 dark:has-data-checked:bg-sky-950/40',
  },
  {
    value: 'down_payment' as const,
    label: 'DP',
    description: 'Bayar sebagian dulu',
    icon: QrCodeIcon,
    iconClassName: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
    activeClassName:
      'has-data-checked:border-amber-500/50 has-data-checked:bg-amber-50/70 dark:has-data-checked:bg-amber-950/40',
  },
]

export type PaymentAndItemsStepProps = {
  draft: PosDraft
  totals: PosTotals
  paymentMethods: readonly PaymentMethodDTO[]
  itemCatalog: readonly ItemCatalogDTO[]
  onChange: (patch: Partial<PosDraft>) => void
  onBack: () => void
  onContinue: () => void
  className?: string
}

function revokePreview(url: string | null) {
  if (url?.startsWith('blob:')) URL.revokeObjectURL(url)
}

/** Step 3: payment timing/method + garment item list with compressed proof photos. */
export function PaymentAndItemsStep({
  draft,
  totals,
  paymentMethods,
  itemCatalog,
  onChange,
  onBack,
  onContinue,
  className,
}: PaymentAndItemsStepProps) {
  const [summaryOpen, setSummaryOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [compressingId, setCompressingId] = useState<string | null>(null)

  const activeMethods = useMemo(
    () => paymentMethods.filter((method) => method.isActive),
    [paymentMethods],
  )

  const catalogOptions = [
    { value: '', label: 'Item bebas (ketik nama)' },
    ...itemCatalog
      .filter((item) => item.isActive)
      .map((item) => ({ value: item.id, label: `${item.name} (${item.sku})` })),
  ]

  const needsPaymentMethod =
    draft.paymentTiming === 'pay_now' ||
    (draft.paymentTiming === 'down_payment' && draft.downPaymentAmount > 0)

  function addItem() {
    const next: PosGarmentItem = {
      localId: createLocalId('item'),
      itemCatalogId: null,
      name: '',
      sku: null,
      notes: '',
      photoFile: null,
      photoPreviewUrl: null,
    }
    onChange({ items: [...draft.items, next] })
  }

  function updateItem(localId: string, patch: Partial<PosGarmentItem>) {
    onChange({
      items: draft.items.map((item) => (item.localId === localId ? { ...item, ...patch } : item)),
    })
  }

  function removeItem(localId: string) {
    const target = draft.items.find((item) => item.localId === localId)
    revokePreview(target?.photoPreviewUrl ?? null)
    onChange({ items: draft.items.filter((item) => item.localId !== localId) })
  }

  async function attachCompressedPhoto(localId: string, fileList: FileList | null) {
    const file = fileList?.[0]
    if (!file) return
    setCompressingId(localId)
    setError(null)
    try {
      const compressed = await compressPosProofImage(file)
      const previewUrl = URL.createObjectURL(compressed)
      const previous = draft.items.find((item) => item.localId === localId)
      revokePreview(previous?.photoPreviewUrl ?? null)
      updateItem(localId, { photoFile: compressed, photoPreviewUrl: previewUrl })
      toast.success('Foto dikompresi dan siap diunggah')
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal memproses foto.'
      setError(message)
      toast.error(message)
    } finally {
      setCompressingId(null)
    }
  }

  function proceedToPreview() {
    setError(null)
    if (needsPaymentMethod && !draft.paymentMethodId) {
      setError('Pilih metode pembayaran.')
      return
    }
    if (draft.paymentTiming === 'down_payment' && draft.downPaymentAmount < 1) {
      setError('Isi nominal DP.')
      return
    }
    if (draft.paymentTiming === 'down_payment' && draft.downPaymentAmount >= totals.total) {
      setError('Nominal DP harus lebih kecil dari total. Pilih Lunas bila membayar penuh.')
      return
    }
    const incomplete = draft.items.some((item) => !item.name.trim())
    if (incomplete) {
      setError('Setiap item pakaian wajib punya nama.')
      return
    }
    onContinue()
  }

  const paymentSummary = (
    <div className="space-y-2 rounded-2xl bg-muted/50 px-3.5 py-3 text-sm">
      <div className="flex justify-between gap-3">
        <span className="text-muted-foreground">Waktu bayar</span>
        <span className="font-medium">{paymentTimingLabel(draft.paymentTiming)}</span>
      </div>
      <div className="flex justify-between gap-3">
        <span className="text-muted-foreground">Pemenuhan</span>
        <span className="font-medium">{fulfillmentLabel(draft.fulfillmentType)}</span>
      </div>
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
      {draft.voucherId && totals.voucherMessage ? (
        <p className="text-sm text-amber-800 dark:text-amber-200">
          Voucher belum diterapkan: {totals.voucherMessage}
        </p>
      ) : null}
      <div className="flex justify-between gap-3">
        <span className="text-muted-foreground">Total</span>
        <Money amount={totals.total} className="font-semibold" />
      </div>
      <div className="flex justify-between gap-3 border-t border-border/70 pt-2">
        <span className="font-medium">Dibayar sekarang</span>
        <Money amount={totals.payableNow} className="font-semibold" />
      </div>
    </div>
  )

  return (
    <div className={cn('flex flex-col gap-4', className)}>
      <FormErrorAlert message={error} />

      <section className="space-y-3">
        <h2 className="font-display text-base font-bold tracking-tight">Waktu bayar</h2>
        <RadioCardGroup
          options={PAYMENT_TIMING_OPTIONS}
          value={draft.paymentTiming}
          aria-label="Waktu pembayaran"
          className="sm:grid-cols-3"
          onValueChange={(value) =>
            onChange({
              paymentTiming: value,
              downPaymentAmount: value === 'down_payment' ? draft.downPaymentAmount : 0,
              paymentMethodId: value === 'pay_later' ? null : draft.paymentMethodId,
            })
          }
        />
      </section>

      {draft.paymentTiming !== 'pay_later' ? (
        <section className="space-y-3">
          <h2 className="font-display text-base font-bold tracking-tight">Metode bayar</h2>
          {activeMethods.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-border px-4 py-5 text-sm text-muted-foreground">
              Belum ada metode pembayaran aktif. Tambahkan di Master Data.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {activeMethods.map((method) => {
                const active = draft.paymentMethodId === method.id
                return (
                  <button
                    key={method.id}
                    type="button"
                    className={cn(
                      'flex h-11 cursor-pointer items-center justify-center rounded-xl border border-border bg-card px-3 text-sm font-medium transition-colors hover:border-foreground/30 active:scale-[0.99]',
                      active && 'border-primary bg-primary/8 text-primary',
                    )}
                    onClick={() => onChange({ paymentMethodId: method.id })}
                  >
                    {method.name}
                  </button>
                )
              })}
            </div>
          )}
          {draft.paymentTiming === 'down_payment' ? (
            <FormField label="Nominal DP" required>
              <CurrencyInput
                value={String(draft.downPaymentAmount || '')}
                className="h-11 text-base sm:text-sm"
                onValueChange={(value) =>
                  onChange({ downPaymentAmount: Number(parseCurrencyInput(value) || '0') })
                }
              />
            </FormField>
          ) : null}
        </section>
      ) : null}

      <section className="space-y-3">
        <h2 className="font-display text-base font-bold tracking-tight">Jenis pemenuhan</h2>
        <SegmentedControl
          ariaLabel="Jenis pemenuhan"
          fullWidthOnMobile
          value={draft.fulfillmentType}
          options={[
            { value: 'in_store', label: 'Di toko' },
            { value: 'pickup', label: 'Jemput' },
            { value: 'delivery', label: 'Antar' },
          ]}
          onValueChange={(value) => onChange({ fulfillmentType: value })}
        />
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-base font-bold tracking-tight">Item pakaian</h2>
          <Button type="button" variant="secondary" className="h-11" onClick={addItem}>
            <PlusIcon className="size-4" aria-hidden="true" />
            Tambah item
          </Button>
        </div>

        {draft.items.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border px-4 py-5 text-center text-sm text-muted-foreground">
            Opsional: catat item pakaian dan unggah foto bukti sebelum submit nota.
          </p>
        ) : (
          <ul className="space-y-3">
            {draft.items.map((item, index) => (
              <li
                key={item.localId}
                className="space-y-3 rounded-2xl border border-border bg-card p-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-medium text-muted-foreground">Item {index + 1}</p>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-11 text-destructive"
                    aria-label={`Hapus item ${index + 1}`}
                    onClick={() => removeItem(item.localId)}
                  >
                    <Trash2Icon className="size-4" aria-hidden="true" />
                  </Button>
                </div>

                <FormField label="Dari katalog">
                  <SimpleSelect
                    options={catalogOptions}
                    value={item.itemCatalogId ?? ''}
                    ariaLabel={`Katalog item ${index + 1}`}
                    triggerClassName="h-11"
                    onValueChange={(value) => {
                      if (!value) {
                        updateItem(item.localId, { itemCatalogId: null })
                        return
                      }
                      const catalog = itemCatalog.find((entry) => entry.id === value)
                      updateItem(item.localId, {
                        itemCatalogId: value,
                        name: catalog?.name ?? item.name,
                        sku: catalog?.sku ?? null,
                      })
                    }}
                  />
                </FormField>

                <FormField label="Nama item" required>
                  <Input
                    value={item.name}
                    className="h-11 text-base sm:text-sm"
                    onChange={(event) => updateItem(item.localId, { name: event.target.value })}
                  />
                </FormField>

                <FormField label="Catatan item">
                  <Textarea
                    value={item.notes}
                    rows={2}
                    className="min-h-16 text-base sm:text-sm"
                    onChange={(event) => updateItem(item.localId, { notes: event.target.value })}
                  />
                </FormField>

                <div className="space-y-2">
                  <label className="text-sm font-medium">Foto bukti</label>
                  {item.photoPreviewUrl ? (
                    <Attachment state={compressingId === item.localId ? 'processing' : 'done'}>
                      <AttachmentMedia variant="image">
                        <img src={item.photoPreviewUrl} alt="" />
                      </AttachmentMedia>
                      <AttachmentContent>
                        <AttachmentTitle>Foto terkompresi</AttachmentTitle>
                        <AttachmentDescription>
                          {item.photoFile
                            ? `${Math.round(item.photoFile.size / 1024)} KB`
                            : 'Siap diunggah'}
                        </AttachmentDescription>
                      </AttachmentContent>
                      <AttachmentActions>
                        <AttachmentAction
                          aria-label="Hapus foto"
                          onClick={() => {
                            revokePreview(item.photoPreviewUrl)
                            updateItem(item.localId, { photoFile: null, photoPreviewUrl: null })
                          }}
                        >
                          <Trash2Icon className="size-4" aria-hidden="true" />
                        </AttachmentAction>
                      </AttachmentActions>
                    </Attachment>
                  ) : (
                    <label className="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-muted/30 px-3 text-sm font-medium transition-colors hover:border-foreground/30">
                      <CameraIcon className="size-4" aria-hidden="true" />
                      {compressingId === item.localId ? 'Memproses…' : 'Unggah foto'}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="sr-only"
                        disabled={compressingId === item.localId}
                        onChange={(event) => {
                          void attachCompressedPhoto(item.localId, event.target.files)
                          event.target.value = ''
                        }}
                      />
                    </label>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="hidden md:block">{paymentSummary}</div>

      <div className="sticky bottom-0 z-10 -mx-1 space-y-2 border-t border-border/60 bg-background/95 px-1 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur">
        <button
          type="button"
          className="flex h-12 w-full cursor-pointer items-center justify-between rounded-2xl border border-border bg-card px-4 text-left shadow-xs md:hidden"
          onClick={() => setSummaryOpen(true)}
        >
          <span className="text-sm text-muted-foreground">Bayar sekarang</span>
          <Money amount={totals.payableNow} className="font-semibold" />
        </button>
        <div className="grid grid-cols-2 gap-2">
          <Button type="button" variant="outline" className="h-11" onClick={onBack}>
            Kembali
          </Button>
          <Button type="button" className="h-11" onClick={proceedToPreview}>
            Preview nota
          </Button>
        </div>
      </div>

      <PosBottomSheet
        open={summaryOpen}
        title="Ringkasan pembayaran"
        onOpenChange={setSummaryOpen}
        footer={
          <Button type="button" className="h-11 w-full" onClick={() => setSummaryOpen(false)}>
            Tutup
          </Button>
        }
      >
        {paymentSummary}
      </PosBottomSheet>
    </div>
  )
}

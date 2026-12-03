import type {
  InventoryItemDTO,
  ServiceInventoryUsageDTO,
} from '@babehwash-laundry-beta/shared/contracts'
import { PlusIcon, Trash2Icon } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SimpleSelect, type SelectOption } from '@/components/ui/select'
import {
  useDeleteServiceInventoryUsage,
  useUpsertServiceInventoryUsage,
} from '@/hooks/api/useInventory'

export type ServiceRecipeEditorProps = {
  serviceId: string
  usageList: readonly ServiceInventoryUsageDTO[]
  inventoryItemList: readonly InventoryItemDTO[]
  organizationId: string | null
  disabled?: boolean
}

const PICK_ITEM_VALUE = '__pick__'

/** Inline editor for service → inventory recipe rows (qty per unit). */
export function ServiceRecipeEditor({
  serviceId,
  usageList,
  inventoryItemList,
  organizationId,
  disabled = false,
}: ServiceRecipeEditorProps) {
  const upsertUsage = useUpsertServiceInventoryUsage()
  const deleteUsage = useDeleteServiceInventoryUsage()
  const [draftItemId, setDraftItemId] = useState(PICK_ITEM_VALUE)
  const [draftQty, setDraftQty] = useState('1')
  const [formError, setFormError] = useState<string | null>(null)

  const inventoryLabelById = new Map(
    inventoryItemList.map((item) => [item.id, `${item.name} (${item.unit})`] as const),
  )

  const usedItemIds = new Set(usageList.map((usage) => usage.inventoryItemId))
  const availableOptions: SelectOption<string>[] = [
    { value: PICK_ITEM_VALUE, label: 'Pilih bahan', disabled: true },
    ...inventoryItemList
      .filter((item) => item.isActive && !usedItemIds.has(item.id))
      .map((item) => ({
        value: item.id,
        label: `${item.name} · ${item.sku}`,
      })),
  ]
  const hasAvailableItems = availableOptions.length > 1

  async function saveUsage(inventoryItemId: string, qtyRaw: string): Promise<boolean> {
    const qty = Number(qtyRaw.replace(',', '.'))
    if (!inventoryItemId || inventoryItemId === PICK_ITEM_VALUE) {
      setFormError('Pilih bahan inventori')
      return false
    }
    if (!Number.isFinite(qty) || qty < 0) {
      setFormError('Qty per unit harus angka ≥ 0')
      return false
    }
    setFormError(null)
    await upsertUsage.mutateAsync({
      params: { organizationId },
      body: { serviceId, inventoryItemId, qtyPerUnit: qty },
    })
    return true
  }

  async function addDraftRow() {
    const ok = await saveUsage(draftItemId, draftQty)
    if (!ok) return
    setDraftItemId(PICK_ITEM_VALUE)
    setDraftQty('1')
  }

  return (
    <div className="space-y-3">
      <div className="space-y-2">
        {usageList.length === 0 ? (
          <p className="rounded-xl bg-muted/40 px-3.5 py-2.5 text-sm text-muted-foreground">
            Belum ada resep bahan. Tambahkan bahan yang terpakai per unit layanan.
          </p>
        ) : (
          usageList.map((usage) => (
            <div
              key={usage.id}
              className="flex flex-wrap items-end gap-2 rounded-xl bg-muted/30 p-3 ring-1 ring-foreground/6"
            >
              <div className="min-w-0 flex-1">
                <p className="text-xs text-muted-foreground">Bahan</p>
                <p className="truncate text-sm font-medium text-foreground">
                  {inventoryLabelById.get(usage.inventoryItemId) ?? usage.inventoryItemId}
                </p>
              </div>
              <div className="w-28">
                <label className="text-xs text-muted-foreground" htmlFor={`usage-qty-${usage.id}`}>
                  Qty / unit
                </label>
                <Input
                  id={`usage-qty-${usage.id}`}
                  type="number"
                  min={0}
                  step="any"
                  defaultValue={String(usage.qtyPerUnit)}
                  disabled={disabled || upsertUsage.isPending}
                  className="mt-1 tabular-nums"
                  onBlur={(event) => {
                    const next = event.target.value
                    if (Number(next) === usage.qtyPerUnit) return
                    void saveUsage(usage.inventoryItemId, next)
                  }}
                />
              </div>
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Hapus resep bahan"
                className="size-9"
                disabled={disabled || deleteUsage.isPending}
                onClick={() =>
                  void deleteUsage.mutateAsync({
                    usageId: usage.id,
                    organizationId,
                  })
                }
              >
                <Trash2Icon className="size-4" aria-hidden="true" />
              </Button>
            </div>
          ))
        )}
      </div>

      <div className="flex flex-col gap-2 rounded-xl border border-dashed border-border p-3 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1 space-y-1.5">
          <label className="text-xs text-muted-foreground" htmlFor="recipe-new-item">
            Bahan baru
          </label>
          <SimpleSelect
            id="recipe-new-item"
            ariaLabel="Bahan inventori"
            placeholder={hasAvailableItems ? 'Pilih bahan' : 'Semua bahan sudah dipakai'}
            options={availableOptions}
            value={draftItemId}
            disabled={disabled || !hasAvailableItems || upsertUsage.isPending}
            onValueChange={setDraftItemId}
          />
        </div>
        <div className="w-full space-y-1.5 sm:w-28">
          <label className="text-xs text-muted-foreground" htmlFor="recipe-new-qty">
            Qty / unit
          </label>
          <Input
            id="recipe-new-qty"
            type="number"
            min={0}
            step="any"
            value={draftQty}
            disabled={disabled || upsertUsage.isPending}
            className="tabular-nums"
            onChange={(event) => setDraftQty(event.target.value)}
          />
        </div>
        <Button
          type="button"
          variant="outline"
          disabled={disabled || draftItemId === PICK_ITEM_VALUE || upsertUsage.isPending}
          onClick={() => void addDraftRow()}
        >
          <PlusIcon className="size-4" aria-hidden="true" />
          Tambah
        </Button>
      </div>
      {formError ? <p className="text-xs text-destructive">{formError}</p> : null}
    </div>
  )
}

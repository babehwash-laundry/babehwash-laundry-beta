import { canSubmitPosOrder, type RoleDTO } from '@babehwash-laundry-beta/shared/auth'
import {
  defaultFullNameFromEmail,
  type DeliveryTaskTypeDTO,
} from '@babehwash-laundry-beta/shared/contracts'
import { BikeIcon, PackageIcon } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { Combobox } from '@/components/ui/combobox'
import { CurrencyInput } from '@/components/ui/currency-input'
import { FormDrawer, FormDrawerFooter } from '@/components/ui/drawer'
import { FormErrorAlert, FormField } from '@/components/ui/field'
import { RadioCardGroup, type RadioCardOption } from '@/components/ui/radio-card-group'
import { SearchInput } from '@/components/ui/search-input'
import { SimpleSelect, type SelectOption } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useCreateDeliveryTask } from '@/hooks/api/useDeliveries'
import { useMemberList } from '@/hooks/api/useMemberList'
import { useOrderDetail, useOrderList } from '@/hooks/api/useOrders'
import { activeOutletId } from '@/lib/access'
import { formatCurrencyInput, parseCurrencyInput } from '@/lib/format'
import { useAppProfile } from '@/lib/use-app-profile'

export type CreateDeliveryDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  role: RoleDTO | null
}

const UNASSIGNED_COURIER = '__unassigned__'

const TASK_TYPE_OPTIONS: readonly RadioCardOption<DeliveryTaskTypeDTO>[] = [
  {
    value: 'pickup',
    label: 'Jemput',
    description: 'Ambil cucian di alamat pelanggan',
    icon: PackageIcon,
    iconClassName: 'bg-capital-soft text-capital',
    activeClassName: 'has-data-checked:border-capital/50 has-data-checked:bg-capital-soft/40',
  },
  {
    value: 'delivery',
    label: 'Antar',
    description: 'Antar cucian siap ke pelanggan',
    icon: BikeIcon,
    iconClassName: 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300',
    activeClassName:
      'has-data-checked:border-sky-500/40 has-data-checked:bg-sky-50/80 dark:has-data-checked:bg-sky-950/30',
  },
]

type CreateDeliveryFormProps = {
  organizationId: string | null
  membershipOutletId: string | null
  onClose: () => void
  onPendingChange: (pending: boolean) => void
}

function CreateDeliveryForm({
  organizationId,
  membershipOutletId,
  onClose,
  onPendingChange,
}: CreateDeliveryFormProps) {
  const createMutation = useCreateDeliveryTask()

  const [orderSearch, setOrderSearch] = useState('')
  const [orderId, setOrderId] = useState('')
  const [taskType, setTaskType] = useState<DeliveryTaskTypeDTO>('delivery')
  const [courierUserId, setCourierUserId] = useState(UNASSIGNED_COURIER)
  const [address, setAddress] = useState('')
  const [codTouched, setCodTouched] = useState(false)
  const [codInput, setCodInput] = useState('')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState<string | null>(null)

  const ordersQuery = useOrderList({
    organizationId,
    page: 1,
    pageSize: 30,
    search: orderSearch.trim() || undefined,
    outletId: membershipOutletId ?? undefined,
    enabled: true,
  })

  const orderDetailQuery = useOrderDetail({
    organizationId,
    orderId,
    enabled: Boolean(orderId),
  })

  const membersQuery = useMemberList({
    organizationId,
    enabled: true,
  })

  const orderOptions = useMemo(
    () =>
      (ordersQuery.data?.items ?? []).map((order) => ({
        value: order.id,
        label: `${order.orderNumber} · ${order.customerName}`,
        keywords: [order.orderNumber, order.customerName, order.customerWhatsapp],
      })),
    [ordersQuery.data?.items],
  )

  const courierOptions = useMemo<SelectOption[]>(() => {
    const couriers = (membersQuery.data ?? []).filter((member) => member.role === 'courier')
    return [
      { value: UNASSIGNED_COURIER, label: 'Belum ditugaskan' },
      ...couriers.map((member) => ({
        value: member.userId,
        label: member.fullName?.trim() || defaultFullNameFromEmail(member.email),
      })),
    ]
  }, [membersQuery.data])

  const detail = orderDetailQuery.data
  const suggestedCod = detail
    ? formatCurrencyInput(String(Math.max(0, detail.total - detail.paidAmount)))
    : ''
  const displayCod = codTouched ? codInput : suggestedCod

  async function submitDeliveryTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!orderId) {
      setError('Pilih order terlebih dahulu.')
      return
    }
    if (!address.trim()) {
      setError('Alamat wajib diisi.')
      return
    }

    const outletId = detail?.outletId ?? membershipOutletId
    if (!outletId) {
      setError('Outlet order tidak ditemukan. Pilih order yang valid.')
      return
    }

    const codDigits = parseCurrencyInput(displayCod)
    const codAmount = codDigits ? Number(codDigits) : null
    if (codAmount !== null && (!Number.isFinite(codAmount) || codAmount < 0)) {
      setError('Nominal COD tidak valid.')
      return
    }

    setError(null)
    onPendingChange(true)
    try {
      await createMutation.mutateAsync({
        params: { organizationId },
        body: {
          outletId,
          orderId,
          taskType,
          courierUserId: courierUserId === UNASSIGNED_COURIER ? null : courierUserId,
          address: address.trim(),
          codAmount,
          notes: notes.trim() || null,
        },
      })
      onClose()
    } catch {
      // Toast handled by mutation hook.
    } finally {
      onPendingChange(false)
    }
  }

  return (
    <form
      id="create-delivery-form"
      className="flex flex-col gap-4"
      onSubmit={(e) => void submitDeliveryTask(e)}
    >
      <FormErrorAlert message={error} />

      <FormField label="Jenis tugas" required>
        <RadioCardGroup
          options={TASK_TYPE_OPTIONS}
          value={taskType}
          aria-label="Jenis tugas kurir"
          className="sm:grid-cols-1"
          onValueChange={setTaskType}
        />
      </FormField>

      <FormField label="Cari order" htmlFor="delivery-order-search">
        <SearchInput
          id="delivery-order-search"
          value={orderSearch}
          placeholder="Nomor order atau nama pelanggan"
          disabled={createMutation.isPending}
          onChange={(event) => setOrderSearch(event.target.value)}
        />
      </FormField>

      <FormField label="Order" htmlFor="delivery-order" required>
        <Combobox
          id="delivery-order"
          options={orderOptions}
          value={orderId}
          placeholder="Pilih order"
          searchPlaceholder="Saring daftar…"
          emptyMessage={ordersQuery.isLoading ? 'Memuat order…' : 'Order tidak ditemukan.'}
          disabled={createMutation.isPending}
          onValueChange={(nextOrderId) => {
            setOrderId(nextOrderId)
            setCodTouched(false)
          }}
        />
      </FormField>

      {orderId && orderDetailQuery.isFetching ? (
        <p className="text-sm text-muted-foreground">Memuat detail order…</p>
      ) : null}

      <FormField label="Kurir" htmlFor="delivery-courier">
        <SimpleSelect
          id="delivery-courier"
          ariaLabel="Pilih kurir"
          options={courierOptions}
          value={courierUserId}
          disabled={createMutation.isPending}
          onValueChange={setCourierUserId}
        />
      </FormField>

      <FormField label="Alamat" htmlFor="delivery-address" required>
        <Textarea
          id="delivery-address"
          value={address}
          maxLength={500}
          disabled={createMutation.isPending}
          placeholder="Alamat lengkap pelanggan"
          onChange={(event) => setAddress(event.target.value)}
        />
      </FormField>

      <FormField
        label="Tagihan COD"
        htmlFor="delivery-cod"
        helperText="Kosongkan jika order sudah lunas."
      >
        <CurrencyInput
          id="delivery-cod"
          value={displayCod}
          emptyFallback=""
          disabled={createMutation.isPending}
          onValueChange={(value) => {
            setCodTouched(true)
            setCodInput(value)
          }}
        />
      </FormField>

      <FormField label="Catatan" htmlFor="delivery-notes">
        <Textarea
          id="delivery-notes"
          value={notes}
          maxLength={1000}
          disabled={createMutation.isPending}
          placeholder="Opsional"
          onChange={(event) => setNotes(event.target.value)}
        />
      </FormField>
    </form>
  )
}

/** Dialog for owner/admin/cashier to schedule a pickup or delivery courier task. */
export function CreateDeliveryDialog({ open, onOpenChange, role }: CreateDeliveryDialogProps) {
  const { me } = useAppProfile()
  const organizationId = me.activeOrganizationId
  const membershipOutletId = activeOutletId(me)
  const canCreate = canSubmitPosOrder(role)
  const [pending, setPending] = useState(false)

  if (!canCreate) return null

  return (
    <FormDrawer
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) setPending(false)
        onOpenChange(nextOpen)
      }}
      title="Buat tugas kurir"
      description="Jadwalkan jemput atau antar untuk order pelanggan."
      footer={
        <FormDrawerFooter
          formId="create-delivery-form"
          submitLabel="Buat tugas"
          loading={pending}
          onCancel={() => onOpenChange(false)}
        />
      }
    >
      {open ? (
        <CreateDeliveryForm
          key="create-delivery-open"
          organizationId={organizationId}
          membershipOutletId={membershipOutletId}
          onClose={() => onOpenChange(false)}
          onPendingChange={setPending}
        />
      ) : null}
    </FormDrawer>
  )
}

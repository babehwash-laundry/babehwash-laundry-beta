import type { OutletDTO } from '@babehwash-laundry-beta/shared/contracts'
import { createFileRoute } from '@tanstack/react-router'
import { Building2Icon, PlusIcon, SearchIcon } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { RequireRole } from '@/components/auth/access'
import { ActiveStatusField, ActiveStatusToggle } from '@/components/master/active-status'
import { MasterNav } from '@/components/master/master-nav'
import { OutletLogoThumb } from '@/components/master/outlet-logo-thumb'
import { PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ConfirmDeleteDialog } from '@/components/ui/dialog'
import { FormDrawer, FormDrawerFooter } from '@/components/ui/drawer'
import { FormErrorAlert, FormField } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { CurrencyInput } from '@/components/ui/currency-input'
import { PhoneInput } from '@/components/ui/phone-input'
import { DEFAULT_PAGE_SIZE } from '@/components/ui/pagination'
import { ResponsiveDataList } from '@/components/ui/responsive-data-list'
import { RowActionButtons } from '@/components/ui/row-actions'
import { SearchInput } from '@/components/ui/search-input'
import { EmptyState, ErrorState, ResponsiveListSkeleton } from '@/components/ui/states'
import { TableCell, TableHead, TableRow } from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { TruncatedText } from '@/components/ui/tooltip'
import {
  useCreateOutlet,
  useDeleteOutlet,
  useOutletList,
  useUpdateOutlet,
  useUploadOutletLogo,
} from '@/hooks/api/useOutlets'
import { formatCurrency, parseCurrencyInput } from '@/lib/format'
import { useAppProfile } from '@/lib/use-app-profile'
import { ApiClientRequestError } from '@/services/http'

export const Route = createFileRoute('/_app/master/outlets')({
  head: () => ({ meta: [{ title: 'Outlet · Babehwash Laundry' }] }),
  component: MasterOutletsPage,
})

type OutletFormState = {
  name: string
  code: string
  address: string
  phone: string
  whatsappNumber: string
  termsAndConditions: string
  taxPercent: string
  serviceFee: string
  isActive: boolean
  logoFile: File | null
}

const emptyForm = (): OutletFormState => ({
  name: '',
  code: '',
  address: '',
  phone: '',
  whatsappNumber: '',
  termsAndConditions: '',
  taxPercent: '0',
  serviceFee: '0',
  isActive: true,
  logoFile: null,
})

function formFromOutlet(outlet: OutletDTO): OutletFormState {
  return {
    name: outlet.name,
    code: outlet.code,
    address: outlet.address ?? '',
    phone: outlet.phone ?? '',
    whatsappNumber: outlet.whatsappNumber ?? '',
    termsAndConditions: outlet.termsAndConditions ?? '',
    taxPercent: String(outlet.taxRateBps / 100),
    serviceFee: String(outlet.serviceFee),
    isActive: outlet.isActive,
    logoFile: null,
  }
}

function MasterOutletsPage() {
  const { role, me } = useAppProfile()
  const organizationId = me.activeOrganizationId

  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [editing, setEditing] = useState<OutletDTO | null>(null)
  const [removing, setRemoving] = useState<OutletDTO | null>(null)
  const [togglingId, setTogglingId] = useState<string | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim())
      setPage(1)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  const listQuery = useOutletList({
    organizationId,
    page,
    pageSize,
    search: search || undefined,
  })

  const updateOutlet = useUpdateOutlet()
  const deleteOutlet = useDeleteOutlet()

  async function toggleActive(item: OutletDTO, nextActive: boolean) {
    setTogglingId(item.id)
    try {
      await updateOutlet.mutateAsync({
        params: { outletId: item.id, organizationId },
        body: { isActive: nextActive },
      })
    } catch {
      // Error toast is handled by useUpdateOutlet.
    } finally {
      setTogglingId((current) => (current === item.id ? null : current))
    }
  }
  const items = listQuery.data?.items ?? []
  const total = listQuery.data?.total ?? 0

  let content
  if (listQuery.isPending) {
    content = <ResponsiveListSkeleton rows={5} columns={5} ariaLabel="Memuat daftar outlet" />
  } else if (listQuery.isError) {
    content = (
      <ErrorState
        description={
          listQuery.error instanceof Error ? listQuery.error.message : 'Daftar outlet gagal dimuat.'
        }
        onRetry={() => void listQuery.refetch()}
      />
    )
  } else if (items.length === 0) {
    content = (
      <EmptyState
        icon={search ? SearchIcon : Building2Icon}
        title={search ? 'Tidak ada outlet yang cocok' : 'Belum ada outlet'}
        description={
          search
            ? 'Ubah kata kunci pencarian.'
            : 'Tambahkan outlet pertama untuk mengatur cabang, pajak, dan S&K.'
        }
        action={
          search ? undefined : (
            <Button type="button" onClick={() => setIsCreateOpen(true)}>
              <PlusIcon className="size-4" aria-hidden="true" />
              Tambah outlet
            </Button>
          )
        }
      />
    )
  } else {
    content = (
      <ResponsiveDataList
        items={items}
        getKey={(item) => item.id}
        desktopTableHeader={
          <TableRow>
            <TableHead>Outlet</TableHead>
            <TableHead>Kode</TableHead>
            <TableHead>Pajak / biaya</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Aksi</TableHead>
          </TableRow>
        }
        renderDesktopRow={(item) => (
          <TableRow>
            <TableCell>
              <div className="flex items-center gap-2.5">
                <OutletLogoThumb
                  outletId={item.id}
                  organizationId={organizationId}
                  hasLogo={Boolean(item.logoObjectKey)}
                />
                <div className="min-w-0">
                  <TruncatedText as="div" text={item.name} className="font-medium" />
                  <TruncatedText
                    as="div"
                    text={item.address?.trim() || 'Tanpa alamat'}
                    className="text-sm text-muted-foreground"
                  />
                </div>
              </div>
            </TableCell>
            <TableCell className="font-mono text-sm tabular-nums">{item.code}</TableCell>
            <TableCell className="text-muted-foreground tabular-nums">
              {item.taxRateBps / 100}% · {formatCurrency(item.serviceFee)}
            </TableCell>
            <TableCell>
              <ActiveStatusToggle
                active={item.isActive}
                pending={togglingId === item.id}
                ariaLabel={`Ubah status aktif ${item.name}`}
                onCheckedChange={(checked) => void toggleActive(item, checked)}
              />
            </TableCell>
            <TableCell className="text-right">
              <RowActionButtons
                itemName={item.name}
                onEdit={() => setEditing(item)}
                onDelete={() => setRemoving(item)}
              />
            </TableCell>
          </TableRow>
        )}
        renderMobileCard={(item) => (
          <Card className="p-4">
            <div className="flex items-start gap-3">
              <OutletLogoThumb
                outletId={item.id}
                organizationId={organizationId}
                hasLogo={Boolean(item.logoObjectKey)}
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <TruncatedText as="div" text={item.name} className="font-semibold" />
                  <ActiveStatusToggle
                    active={item.isActive}
                    pending={togglingId === item.id}
                    ariaLabel={`Ubah status aktif ${item.name}`}
                    onCheckedChange={(checked) => void toggleActive(item, checked)}
                  />
                </div>
                <p className="mt-1 font-mono text-sm text-muted-foreground tabular-nums">
                  {item.code}
                </p>
                <p className="mt-1 text-sm text-muted-foreground tabular-nums">
                  Pajak {item.taxRateBps / 100}% · {formatCurrency(item.serviceFee)}
                </p>
              </div>
            </div>
            <div className="mt-3 flex justify-end">
              <RowActionButtons
                size="mobile"
                itemName={item.name}
                onEdit={() => setEditing(item)}
                onDelete={() => setRemoving(item)}
              />
            </div>
          </Card>
        )}
        pagination={{
          page,
          pageSize,
          total,
          itemLabel: 'outlet',
          ariaLabel: 'Paginasi outlet',
          onPageChange: setPage,
          onPageSizeChange: (next) => {
            setPageSize(next)
            setPage(1)
          },
        }}
      />
    )
  }

  return (
    <RequireRole role={role} action="master.manage">
      <div className="mx-auto flex w-full max-w-6xl min-w-0 flex-col gap-6 *:min-w-0">
        <PageHeader
          title="Outlet"
          description="Profil cabang, logo, S&K, pajak, dan biaya layanan."
        >
          <Button type="button" disabled={!organizationId} onClick={() => setIsCreateOpen(true)}>
            <PlusIcon className="size-4" aria-hidden="true" />
            Tambah outlet
          </Button>
        </PageHeader>
        <MasterNav />
        <SearchInput
          value={searchInput}
          placeholder="Cari nama atau kode outlet"
          aria-label="Cari outlet"
          onChange={(event) => setSearchInput(event.target.value)}
        />
        {content}
      </div>

      <OutletFormDialog
        open={isCreateOpen}
        mode="create"
        organizationId={organizationId}
        onOpenChange={setIsCreateOpen}
      />
      <OutletFormDialog
        open={editing !== null}
        mode="edit"
        organizationId={organizationId}
        outlet={editing}
        onOpenChange={(open) => {
          if (!open) setEditing(null)
        }}
      />
      <ConfirmDeleteDialog
        open={removing !== null}
        loading={deleteOutlet.isPending}
        title="Hapus outlet?"
        itemName={removing?.name ?? 'Outlet'}
        impactText="akan dinonaktifkan dari daftar master. Data historis order tetap tersimpan."
        confirmLabel="Hapus outlet"
        onOpenChange={(open) => {
          if (!open && !deleteOutlet.isPending) setRemoving(null)
        }}
        onConfirm={async () => {
          if (!removing) return
          await deleteOutlet.mutateAsync({ outletId: removing.id, organizationId })
          setRemoving(null)
        }}
      />
    </RequireRole>
  )
}

type ParsedOutletForm =
  | { ok: false; error: string }
  | {
      ok: true
      payload: {
        name: string
        code: string
        address: string | undefined
        phone: string | undefined
        whatsappNumber: string | undefined
        termsAndConditions: string | undefined
        taxRateBps: number
        serviceFee: number
        isActive: boolean
      }
    }

function parseOutletForm(form: OutletFormState): ParsedOutletForm {
  const name = form.name.trim()
  const code = form.code.trim()
  if (!name || !code) {
    return { ok: false, error: 'Nama dan kode wajib diisi' }
  }
  const taxPercent = Number(form.taxPercent.replace(',', '.'))
  if (!Number.isFinite(taxPercent) || taxPercent < 0 || taxPercent > 100) {
    return { ok: false, error: 'Pajak harus antara 0–100%' }
  }
  const serviceFee = Number(parseCurrencyInput(form.serviceFee) || '0')
  if (!Number.isFinite(serviceFee) || serviceFee < 0) {
    return { ok: false, error: 'Biaya layanan tidak valid' }
  }

  return {
    ok: true,
    payload: {
      name,
      code,
      address: form.address.trim() || undefined,
      phone: form.phone.trim() || undefined,
      whatsappNumber: form.whatsappNumber.trim() || undefined,
      termsAndConditions: form.termsAndConditions.trim() || undefined,
      taxRateBps: Math.round(taxPercent * 100),
      serviceFee,
      isActive: form.isActive,
    },
  }
}

function OutletFormDialog({
  open,
  mode,
  organizationId,
  outlet = null,
  onOpenChange,
}: {
  open: boolean
  mode: 'create' | 'edit'
  organizationId: string | null
  outlet?: OutletDTO | null
  onOpenChange: (open: boolean) => void
}) {
  const createOutlet = useCreateOutlet()
  const updateOutlet = useUpdateOutlet()
  const uploadLogo = useUploadOutletLogo()
  const [form, setForm] = useState<OutletFormState>(() =>
    outlet ? formFromOutlet(outlet) : emptyForm(),
  )
  const [error, setError] = useState<string | null>(null)
  const resetKey = open ? (mode === 'create' ? 'create' : (outlet?.id ?? 'edit')) : null
  const [prevResetKey, setPrevResetKey] = useState<string | null>(resetKey)
  if (resetKey !== prevResetKey) {
    setPrevResetKey(resetKey)
    if (resetKey !== null) {
      setForm(outlet ? formFromOutlet(outlet) : emptyForm())
      setError(null)
    }
  }
  const isPending = createOutlet.isPending || updateOutlet.isPending || uploadLogo.isPending

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const parsed = parseOutletForm(form)
    if (!parsed.ok) {
      setError(parsed.error)
      return
    }

    try {
      setError(null)
      let outletId = outlet?.id
      if (mode === 'create') {
        const created = await createOutlet.mutateAsync({
          params: { organizationId },
          body: parsed.payload,
        })
        outletId = created.id
      } else if (outlet) {
        await updateOutlet.mutateAsync({
          params: { outletId: outlet.id, organizationId },
          body: parsed.payload,
        })
      }
      if (outletId && form.logoFile) {
        await uploadLogo.mutateAsync({
          params: { outletId, organizationId },
          body: { file: form.logoFile },
        })
      }
      onOpenChange(false)
    } catch (err) {
      setError(
        err instanceof ApiClientRequestError
          ? err.message
          : mode === 'create'
            ? 'Gagal menambahkan outlet'
            : 'Gagal memperbarui outlet',
      )
    }
  }

  const footer = (
    <FormDrawerFooter
      formId="outlet-form"
      submitLabel="Simpan"
      loading={isPending}
      onCancel={() => onOpenChange(false)}
    />
  )

  return (
    <FormDrawer
      open={open}
      title={mode === 'create' ? 'Tambah outlet' : `Edit ${outlet?.name ?? 'outlet'}`}
      footer={footer}
      size="lg"
      onOpenChange={onOpenChange}
    >
      <form
        id="outlet-form"
        className="flex flex-col gap-4"
        onSubmit={(event) => void submit(event)}
      >
        <FormErrorAlert message={error} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label="Nama" htmlFor="outlet-name" required>
            <Input
              id="outlet-name"
              value={form.name}
              disabled={isPending}
              onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
            />
          </FormField>
          <FormField label="Kode" htmlFor="outlet-code" required>
            <Input
              id="outlet-code"
              value={form.code}
              disabled={isPending}
              className="font-mono"
              onChange={(event) => setForm((prev) => ({ ...prev, code: event.target.value }))}
            />
          </FormField>
        </div>
        <FormField label="Alamat" htmlFor="outlet-address">
          <Textarea
            id="outlet-address"
            value={form.address}
            disabled={isPending}
            rows={2}
            onChange={(event) => setForm((prev) => ({ ...prev, address: event.target.value }))}
          />
        </FormField>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label="Telepon" htmlFor="outlet-phone">
            <PhoneInput
              id="outlet-phone"
              value={form.phone}
              disabled={isPending}
              placeholder="217901234"
              onValueChange={(value) => setForm((prev) => ({ ...prev, phone: value }))}
            />
          </FormField>
          <FormField label="WhatsApp" htmlFor="outlet-wa">
            <PhoneInput
              id="outlet-wa"
              value={form.whatsappNumber}
              disabled={isPending}
              placeholder="81234567890"
              onValueChange={(value) => setForm((prev) => ({ ...prev, whatsappNumber: value }))}
            />
          </FormField>
        </div>
        <FormField label="Syarat & ketentuan" htmlFor="outlet-tnc">
          <Textarea
            id="outlet-tnc"
            value={form.termsAndConditions}
            disabled={isPending}
            rows={4}
            onChange={(event) =>
              setForm((prev) => ({ ...prev, termsAndConditions: event.target.value }))
            }
          />
        </FormField>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label="Pajak (%)" htmlFor="outlet-tax">
            <Input
              id="outlet-tax"
              inputMode="decimal"
              value={form.taxPercent}
              disabled={isPending}
              className="tabular-nums"
              onChange={(event) => setForm((prev) => ({ ...prev, taxPercent: event.target.value }))}
            />
          </FormField>
          <FormField label="Biaya layanan" htmlFor="outlet-fee">
            <CurrencyInput
              id="outlet-fee"
              value={form.serviceFee}
              disabled={isPending}
              onValueChange={(value) => setForm((prev) => ({ ...prev, serviceFee: value }))}
            />
          </FormField>
        </div>
        <FormField label="Logo (JPEG/PNG/WebP, maks 2 MB)" htmlFor="outlet-logo">
          <Input
            id="outlet-logo"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={isPending}
            onChange={(event) =>
              setForm((prev) => ({ ...prev, logoFile: event.target.files?.[0] ?? null }))
            }
          />
        </FormField>
        <ActiveStatusField
          label="Outlet aktif"
          description="Tampilkan outlet ini di kasir dan daftar cabang aktif."
          checked={form.isActive}
          disabled={isPending}
          onCheckedChange={(checked) => setForm((prev) => ({ ...prev, isActive: checked }))}
        />
      </form>
    </FormDrawer>
  )
}

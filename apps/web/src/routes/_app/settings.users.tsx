import type { RoleDTO } from '@babehwash-laundry-beta/shared/auth'
import {
  defaultFullNameFromEmail,
  type CreateInvitationResponse,
  type MemberDTO,
} from '@babehwash-laundry-beta/shared/contracts'
import { createFileRoute } from '@tanstack/react-router'
import { CheckIcon, CopyIcon, MailPlusIcon, PlusIcon, UsersIcon } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { RequireRole } from '@/components/auth/access'
import { PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ConfirmDeleteDialog } from '@/components/ui/dialog'
import { FormDrawer, FormDrawerFooter, NestedFormDrawer } from '@/components/ui/drawer'
import { FormErrorAlert, FormField } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/ui/password-input'
import { RowActionButtons } from '@/components/ui/row-actions'
import { SimpleSelect, type SelectOption } from '@/components/ui/select'
import {
  EmptyState,
  ErrorState,
  ResponsiveListSkeleton,
  StatusNotice,
} from '@/components/ui/states'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { TruncatedText } from '@/components/ui/tooltip'
import { UserAvatar } from '@/components/ui/user-avatar'
import { useCreateMember } from '@/hooks/api/useCreateMember'
import { useUpdateMember } from '@/hooks/api/useUpdateMember'
import { useOutletList } from '@/hooks/api/useOutlets'
import {
  useCreateMemberForm,
  useEditMemberForm,
  useUsersSettings,
} from '@/hooks/domain/useUsersSettings'
import { validateMemberCreate, validateMemberUpdate } from '@/lib/members'
import { toast } from '@/stores/toast'
import { createInvitation } from '@/lib/organizations'
import { ApiClientRequestError } from '@/services/http'
import type { CreateMemberRequestBodyDTO } from '@/services/members/post'
import type { UpdateMemberRequestBodyDTO } from '@/services/members/patch'

export const Route = createFileRoute('/_app/settings/users')({
  head: () => ({ meta: [{ title: 'Pengguna · Babehwash Laundry' }] }),
  component: UsersSettingsPage,
})

const ROLE_OPTIONS: readonly SelectOption<RoleDTO>[] = [
  { value: 'owner', label: 'Owner' },
  { value: 'admin', label: 'Admin' },
  { value: 'cashier', label: 'Kasir' },
  { value: 'workshop', label: 'Workshop' },
  { value: 'courier', label: 'Kurir' },
  { value: 'viewer', label: 'Viewer' },
]

const ROLE_LABEL: Record<RoleDTO, string> = {
  owner: 'Owner',
  admin: 'Admin',
  cashier: 'Kasir',
  workshop: 'Workshop',
  courier: 'Kurir',
  viewer: 'Viewer',
}

const OPERATIONAL_ROLES = new Set<RoleDTO>(['cashier', 'workshop', 'courier'])
const NO_OUTLET_VALUE = '__none__'

function UsersSettingsPage() {
  const {
    me,
    role,
    organizationId,
    memberList,
    ownerCount,
    editingIsLastOwner,
    isLoadingMembers,
    isMembersError,
    membersErrorMessage,
    notice,
    isCreateDialogOpen,
    editingMember,
    removingMember,
    isRemovingMember,
    refetchMembers,
    dismissNotice,
    showCreateDialog,
    changeCreateDialogOpen,
    showEditDialog,
    changeEditDialogOpen,
    showRemoveDialog,
    changeRemoveDialogOpen,
    completeCreateMember,
    completeEditMember,
    confirmRemoveMember,
  } = useUsersSettings()

  const outletsQuery = useOutletList({
    organizationId,
    page: 1,
    pageSize: 100,
    enabled: Boolean(organizationId),
  })

  const outletNameById = new Map(
    (outletsQuery.data?.items ?? []).map((outlet) => [outlet.id, outlet.name] as const),
  )

  const outletOptions: SelectOption<string>[] = [
    { value: NO_OUTLET_VALUE, label: 'Tanpa outlet' },
    ...(outletsQuery.data?.items ?? []).map((outlet) => ({
      value: outlet.id,
      label: outlet.name,
    })),
  ]

  const [isInviteDialogOpen, setIsInviteDialogOpen] = useState(false)

  const noticeBanner = notice ? (
    <StatusNotice tone={notice.tone} text={notice.text} onDismiss={dismissNotice} />
  ) : null

  let contentView
  if (isLoadingMembers) {
    contentView = <ResponsiveListSkeleton rows={4} columns={5} ariaLabel="Memuat daftar pengguna" />
  } else if (isMembersError) {
    contentView = (
      <ErrorState description={membersErrorMessage} onRetry={() => void refetchMembers()} />
    )
  } else if (memberList.length === 0) {
    contentView = (
      <EmptyState
        icon={UsersIcon}
        title="Belum ada pengguna"
        description="Tambahkan akun pengguna dan tentukan perannya di organisasi ini."
      />
    )
  } else {
    contentView = (
      <Card className="overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nama</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Peran</TableHead>
              <TableHead>Outlet</TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {memberList.map((member) => {
              const isSelf = member.userId === me.user.id
              const isLastOwner = member.role === 'owner' && ownerCount <= 1
              const displayName = member.fullName?.trim() || member.email
              const outletLabel = member.outletId
                ? (outletNameById.get(member.outletId) ?? 'Outlet')
                : '—'
              const selfBadge = isSelf ? (
                <span className="text-sm text-muted-foreground">Anda</span>
              ) : null
              const memberActions = isSelf ? null : (
                <RowActionButtons
                  itemName={displayName}
                  onEdit={() => showEditDialog(member)}
                  onDelete={isLastOwner ? undefined : () => showRemoveDialog(member)}
                />
              )

              return (
                <TableRow key={member.id}>
                  <TableCell>
                    <div className="flex items-center gap-2.5">
                      <UserAvatar
                        size="sm"
                        avatarUrl={member.avatarUrl}
                        avatarPreset={member.avatarPreset}
                        hasCustomAvatar={member.hasCustomAvatar}
                        fullName={member.fullName}
                        email={member.email}
                      />
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <TruncatedText
                          as="span"
                          text={member.fullName?.trim() || 'Tanpa nama'}
                          className="font-medium"
                        />
                        {selfBadge}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <TruncatedText as="span" text={member.email} />
                  </TableCell>
                  <TableCell>{ROLE_LABEL[member.role]}</TableCell>
                  <TableCell>
                    <TruncatedText as="span" text={outletLabel} />
                  </TableCell>
                  <TableCell className="text-right">{memberActions}</TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </Card>
    )
  }

  return (
    <RequireRole role={role} action="users.manage">
      <div className="mx-auto flex max-w-6xl flex-col gap-6">
        <PageHeader title="Pengguna">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={!organizationId}
              onClick={() => setIsInviteDialogOpen(true)}
            >
              <MailPlusIcon className="size-4" aria-hidden="true" />
              Undang anggota
            </Button>
            <Button type="button" disabled={!organizationId} onClick={showCreateDialog}>
              <PlusIcon className="size-4" aria-hidden="true" />
              Tambah pengguna
            </Button>
          </div>
        </PageHeader>
        {noticeBanner}
        {contentView}
      </div>

      <InviteMemberDialog
        open={isInviteDialogOpen}
        organizationId={organizationId}
        onOpenChange={setIsInviteDialogOpen}
      />
      <CreateMemberDialog
        open={isCreateDialogOpen}
        organizationId={organizationId}
        outletOptions={outletOptions}
        onOpenChange={changeCreateDialogOpen}
        onSaved={completeCreateMember}
      />
      <EditMemberDialog
        organizationId={organizationId}
        member={editingMember}
        initialOutletId={editingMember?.outletId ?? null}
        isLastOwner={editingIsLastOwner}
        outletOptions={outletOptions}
        onOpenChange={changeEditDialogOpen}
        onSaved={completeEditMember}
      />
      <ConfirmDeleteDialog
        open={removingMember !== null}
        loading={isRemovingMember}
        title="Hapus pengguna?"
        itemName={removingMember?.fullName?.trim() || removingMember?.email || 'Pengguna'}
        impactText="akan dicabut aksesnya dari organisasi ini. Akun yang tidak terhubung ke organisasi atau catatan modal lain juga akan dihapus permanen."
        confirmLabel="Hapus pengguna"
        onOpenChange={changeRemoveDialogOpen}
        onConfirm={confirmRemoveMember}
      />
    </RequireRole>
  )
}

function CreateMemberDialog({
  open,
  organizationId,
  outletOptions,
  onOpenChange,
  onSaved,
}: {
  open: boolean
  organizationId: string | null
  outletOptions: readonly SelectOption<string>[]
  onOpenChange: (open: boolean) => void
  onSaved: (text: string) => void
}) {
  const createMember = useCreateMember()
  const {
    fullName,
    email,
    password,
    isPasswordVisible,
    roleValue,
    errors,
    isPending,
    togglePasswordVisibility,
    changeDialogOpen,
    updateFullName,
    updateEmail,
    updatePassword,
    updateRole,
  } = useCreateMemberForm({
    organizationId,
    onOpenChange,
    onSaved,
  })
  const [outletId, setOutletId] = useState(NO_OUTLET_VALUE)
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [prevOpen, setPrevOpen] = useState(open)
  if (open !== prevOpen) {
    setPrevOpen(open)
    if (open) {
      setOutletId(NO_OUTLET_VALUE)
      setFormError(null)
    }
  }

  async function submitCreateMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const parsed = validateMemberCreate({ fullName, email, password, role: roleValue })
    if (!parsed.ok) {
      setFormError(
        parsed.errors.email ??
          parsed.errors.password ??
          parsed.errors.fullName ??
          parsed.errors.role ??
          'Periksa formulir',
      )
      return
    }
    const resolvedOutletId = outletId === NO_OUTLET_VALUE ? null : outletId
    if (OPERATIONAL_ROLES.has(roleValue) && !resolvedOutletId) {
      setFormError('Role operasional wajib terikat ke outlet')
      return
    }
    setSubmitting(true)
    setFormError(null)
    try {
      const body: CreateMemberRequestBodyDTO = {
        ...parsed.value,
        outletId: resolvedOutletId,
      }
      await createMember.mutateAsync({
        params: { organizationId },
        body,
      })
      setOutletId(NO_OUTLET_VALUE)
      onSaved('Pengguna ditambahkan')
      onOpenChange(false)
    } catch (error) {
      const message =
        error instanceof ApiClientRequestError ? error.message : 'Pengguna gagal ditambahkan'
      setFormError(message)
      toast.error(message)
    } finally {
      setSubmitting(false)
    }
  }

  const busy = isPending || submitting
  const dialogFooter = (
    <FormDrawerFooter
      formId="add-member-form"
      submitLabel="Simpan"
      loading={busy}
      onCancel={() => changeDialogOpen(false)}
    />
  )

  return (
    <FormDrawer
      open={open}
      title="Tambah pengguna"
      footer={dialogFooter}
      onOpenChange={changeDialogOpen}
    >
      <form
        id="add-member-form"
        className="flex flex-col gap-4"
        onSubmit={(event) => void submitCreateMember(event)}
      >
        <FormErrorAlert message={formError ?? errors.form} />
        <FormField
          label="Nama lengkap"
          htmlFor="member-full-name"
          helperText="Kosongkan untuk mengisi otomatis dari nama email."
          error={errors.fullName}
        >
          <Input
            id="member-full-name"
            value={fullName}
            autoComplete="name"
            placeholder={defaultFullNameFromEmail(email) || 'Otomatis dari email jika kosong'}
            disabled={busy}
            onChange={(event) => updateFullName(event.target.value)}
          />
        </FormField>
        <FormField label="Email" htmlFor="member-email" required error={errors.email}>
          <Input
            id="member-email"
            type="email"
            value={email}
            autoComplete="email"
            disabled={busy}
            onChange={(event) => updateEmail(event.target.value)}
          />
        </FormField>
        <FormField
          label="Kata sandi"
          htmlFor="member-password"
          required
          helperText="Minimal 8 karakter."
          error={errors.password}
        >
          <PasswordInput
            id="member-password"
            value={password}
            autoComplete="new-password"
            disabled={busy}
            isPasswordVisible={isPasswordVisible}
            onTogglePasswordVisibility={togglePasswordVisibility}
            onChange={(event) => updatePassword(event.target.value)}
          />
        </FormField>
        <FormField label="Peran" htmlFor="member-role" required error={errors.role}>
          <SimpleSelect
            id="member-role"
            ariaLabel="Peran pengguna"
            options={ROLE_OPTIONS}
            value={roleValue}
            disabled={busy}
            ariaInvalid={Boolean(errors.role)}
            onValueChange={updateRole}
          />
        </FormField>
        <FormField
          label="Outlet"
          htmlFor="member-outlet"
          required={OPERATIONAL_ROLES.has(roleValue)}
          helperText="Wajib untuk kasir, workshop, dan kurir."
        >
          <SimpleSelect
            id="member-outlet"
            ariaLabel="Outlet pengguna"
            options={outletOptions}
            value={outletId}
            disabled={busy}
            onValueChange={setOutletId}
          />
        </FormField>
      </form>
    </FormDrawer>
  )
}

function EditMemberDialog({
  organizationId,
  member,
  initialOutletId,
  isLastOwner,
  outletOptions,
  onOpenChange,
  onSaved,
}: {
  organizationId: string | null
  member: MemberDTO | null
  initialOutletId: string | null
  isLastOwner: boolean
  outletOptions: readonly SelectOption<string>[]
  onOpenChange: (open: boolean) => void
  onSaved: (text: string) => void
}) {
  const updateMember = useUpdateMember()
  const {
    fullName,
    email,
    roleValue,
    password,
    isPasswordVisible,
    errors,
    isPending,
    togglePasswordVisibility,
    changeDialogOpen,
    updateFullName,
    updateEmail,
    updateRole,
    updatePassword,
  } = useEditMemberForm({
    organizationId,
    member,
    onOpenChange,
    onSaved,
  })
  const [outletId, setOutletId] = useState(initialOutletId ?? NO_OUTLET_VALUE)
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const resetKey = member?.id ?? null
  const [prevResetKey, setPrevResetKey] = useState<string | null>(resetKey)
  if (resetKey !== prevResetKey) {
    setPrevResetKey(resetKey)
    if (resetKey !== null) {
      setOutletId(initialOutletId ?? NO_OUTLET_VALUE)
      setFormError(null)
    }
  }

  async function submitEditMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!member) return
    const parsed = validateMemberUpdate(
      { fullName, email, password, role: roleValue },
      { fullName: member.fullName, email: member.email, role: member.role },
    )
    if (!parsed.ok && Object.keys(parsed.errors).length > 0 && !parsed.errors.form) {
      setFormError(
        parsed.errors.email ??
          parsed.errors.fullName ??
          parsed.errors.password ??
          parsed.errors.role ??
          'Periksa formulir',
      )
      return
    }
    const nextOutletId = outletId === NO_OUTLET_VALUE ? null : outletId
    if (OPERATIONAL_ROLES.has(roleValue) && !nextOutletId) {
      setFormError('Role operasional wajib terikat ke outlet')
      return
    }

    const outletChanged = nextOutletId !== (initialOutletId ?? null)
    const body: UpdateMemberRequestBodyDTO = {
      ...(parsed.ok ? parsed.value : {}),
      ...(outletChanged ? { outletId: nextOutletId } : {}),
    }

    if (Object.keys(body).length === 0) {
      setFormError('Tidak ada perubahan untuk disimpan')
      return
    }

    setSubmitting(true)
    setFormError(null)
    try {
      await updateMember.mutateAsync({
        params: { membershipId: member.id, organizationId },
        body,
      })
      onSaved('Data pengguna diperbarui')
      onOpenChange(false)
    } catch (error) {
      const message =
        error instanceof ApiClientRequestError ? error.message : 'Data pengguna gagal diperbarui'
      setFormError(message)
      toast.error(message)
    } finally {
      setSubmitting(false)
    }
  }

  const busy = isPending || submitting
  const dialogTitle = member ? `Edit ${member.fullName?.trim() || member.email}` : 'Edit pengguna'
  const roleHelperText = isLastOwner ? 'Minimal harus ada satu owner di organisasi.' : undefined
  const dialogFooter = (
    <FormDrawerFooter
      formId="edit-member-form"
      submitLabel="Simpan"
      loading={busy}
      onCancel={() => onOpenChange(false)}
    />
  )

  return (
    <FormDrawer
      open={member !== null}
      title={dialogTitle}
      footer={dialogFooter}
      onOpenChange={changeDialogOpen}
    >
      <form
        id="edit-member-form"
        className="flex flex-col gap-4"
        onSubmit={(event) => void submitEditMember(event)}
      >
        <FormErrorAlert message={formError ?? errors.form} />
        <FormField
          label="Nama lengkap"
          htmlFor="member-edit-full-name"
          required
          error={errors.fullName}
        >
          <Input
            id="member-edit-full-name"
            value={fullName}
            autoComplete="name"
            disabled={busy}
            onChange={(event) => updateFullName(event.target.value)}
          />
        </FormField>
        <FormField label="Email" htmlFor="member-edit-email" required error={errors.email}>
          <Input
            id="member-edit-email"
            type="email"
            value={email}
            autoComplete="email"
            disabled={busy}
            onChange={(event) => updateEmail(event.target.value)}
          />
        </FormField>
        <FormField
          label="Peran"
          htmlFor="member-edit-role"
          required
          helperText={roleHelperText}
          error={errors.role}
        >
          <SimpleSelect
            id="member-edit-role"
            ariaLabel="Peran pengguna"
            options={ROLE_OPTIONS}
            value={roleValue}
            disabled={busy || isLastOwner}
            ariaInvalid={Boolean(errors.role)}
            onValueChange={updateRole}
          />
        </FormField>
        <FormField
          label="Outlet"
          htmlFor="member-edit-outlet"
          required={OPERATIONAL_ROLES.has(roleValue)}
          helperText="Wajib untuk kasir, workshop, dan kurir."
        >
          <SimpleSelect
            id="member-edit-outlet"
            ariaLabel="Outlet pengguna"
            options={outletOptions}
            value={outletId}
            disabled={busy}
            onValueChange={setOutletId}
          />
        </FormField>
        <FormField
          label="Kata sandi baru (opsional)"
          htmlFor="member-edit-password"
          error={errors.password}
        >
          <PasswordInput
            id="member-edit-password"
            value={password}
            autoComplete="new-password"
            placeholder="Kosongkan jika tidak diubah"
            disabled={busy}
            isPasswordVisible={isPasswordVisible}
            onTogglePasswordVisibility={togglePasswordVisibility}
            onChange={(event) => updatePassword(event.target.value)}
          />
        </FormField>
      </form>
    </FormDrawer>
  )
}

interface InviteMemberDialogProps {
  open: boolean
  organizationId: string | null
  onOpenChange: (open: boolean) => void
}

function InviteMemberDialog({ open, organizationId, onOpenChange }: InviteMemberDialogProps) {
  const [email, setEmail] = useState('')
  const [roleValue, setRoleValue] = useState<RoleDTO>('viewer')
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [copyError, setCopyError] = useState<string | null>(null)
  const [createdInvitation, setCreatedInvitation] = useState<CreateInvitationResponse | null>(null)
  const [copiedField, setCopiedField] = useState<'link' | 'token' | null>(null)

  function resetForm() {
    setEmail('')
    setRoleValue('viewer')
    setFormError(null)
    setCopyError(null)
    setCreatedInvitation(null)
    setCopiedField(null)
  }

  function closeInvitationStage() {
    setCreatedInvitation(null)
    setCopiedField(null)
    setCopyError(null)
  }

  function changeDialogOpen(nextOpen: boolean) {
    if (!nextOpen) {
      resetForm()
    }
    onOpenChange(nextOpen)
  }

  async function submitInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!organizationId || submitting) return

    const normalizedEmail = email.trim()
    if (!normalizedEmail) {
      setFormError('Email anggota wajib diisi.')
      return
    }

    setSubmitting(true)
    setFormError(null)
    setCopyError(null)
    try {
      const created = await createInvitation(organizationId, {
        email: normalizedEmail,
        role: roleValue,
      })
      setCreatedInvitation(created)
      toast.success('Undangan berhasil dibuat.')
    } catch (error) {
      const message =
        error instanceof ApiClientRequestError ? error.message : 'Undangan gagal dibuat.'
      setFormError(message)
      toast.error(message)
    } finally {
      setSubmitting(false)
    }
  }

  async function copyValue(field: 'link' | 'token', value: string) {
    try {
      await navigator.clipboard.writeText(value)
      setCopyError(null)
      setCopiedField(field)
      window.setTimeout(() => {
        setCopiedField((current) => (current === field ? null : current))
      }, 2000)
    } catch {
      setCopyError('Gagal menyalin ke papan klip. Salin teks secara manual.')
    }
  }

  const inviteLink = createdInvitation
    ? `${typeof window !== 'undefined' ? window.location.origin : ''}/invite/${createdInvitation.inviteToken}`
    : ''

  const inviteFooter = (
    <FormDrawerFooter
      formId="invite-member-form"
      submitLabel="Buat undangan"
      loading={submitting}
      onCancel={() => changeDialogOpen(false)}
    />
  )

  const invitationResultFooter = (
    <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
      <Button
        type="button"
        variant="outline"
        className="min-h-11 w-full sm:w-auto"
        onClick={resetForm}
      >
        Undang lagi
      </Button>
      <Button
        type="button"
        className="min-h-11 w-full sm:w-auto"
        onClick={() => changeDialogOpen(false)}
      >
        Selesai
      </Button>
    </div>
  )

  return (
    <FormDrawer
      open={open}
      title="Undang anggota"
      footer={inviteFooter}
      onOpenChange={changeDialogOpen}
    >
      <form
        id="invite-member-form"
        className="flex flex-col gap-4"
        onSubmit={(event) => void submitInvite(event)}
      >
        <FormErrorAlert message={formError} />
        <FormField
          label="Email"
          htmlFor="invite-email"
          required
          helperText="Bagikan tautan atau kode undangan setelah dibuat."
        >
          <Input
            id="invite-email"
            type="email"
            value={email}
            autoComplete="email"
            placeholder="nama@contoh.com"
            disabled={submitting}
            onChange={(event) => {
              setEmail(event.target.value)
              setFormError(null)
            }}
          />
        </FormField>
        <FormField label="Peran" htmlFor="invite-role" required>
          <SimpleSelect
            id="invite-role"
            ariaLabel="Peran undangan"
            options={ROLE_OPTIONS}
            value={roleValue}
            disabled={submitting}
            onValueChange={setRoleValue}
          />
        </FormField>
      </form>

      <NestedFormDrawer
        open={createdInvitation !== null}
        title="Undangan siap dibagikan"
        description="Bagikan tautan atau kode ini kepada anggota baru."
        footer={invitationResultFooter}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) closeInvitationStage()
        }}
      >
        {createdInvitation ? (
          <div className="flex flex-col gap-4">
            <FormErrorAlert message={copyError} />
            <p className="text-sm text-foreground">
              Undangan untuk{' '}
              <span className="font-medium">{createdInvitation.invitation.email}</span> sebagai{' '}
              <span className="font-medium">{ROLE_LABEL[createdInvitation.invitation.role]}</span>{' '}
              siap dibagikan.
            </p>
            <FormField label="Tautan undangan" htmlFor="invite-created-link">
              <div className="flex items-center gap-2">
                <Input
                  id="invite-created-link"
                  value={inviteLink}
                  readOnly
                  onFocus={(event) => event.currentTarget.select()}
                />
                <Button
                  type="button"
                  variant="outline"
                  className="shrink-0"
                  onClick={() => void copyValue('link', inviteLink)}
                >
                  {copiedField === 'link' ? (
                    <>
                      <CheckIcon className="size-4" aria-hidden="true" />
                      Tersalin
                    </>
                  ) : (
                    <>
                      <CopyIcon className="size-4" aria-hidden="true" />
                      Salin tautan
                    </>
                  )}
                </Button>
              </div>
            </FormField>
            <FormField label="Kode undangan" htmlFor="invite-created-token">
              <div className="flex items-center gap-2">
                <Input
                  id="invite-created-token"
                  value={createdInvitation.inviteToken}
                  readOnly
                  onFocus={(event) => event.currentTarget.select()}
                />
                <Button
                  type="button"
                  variant="outline"
                  className="shrink-0"
                  onClick={() => void copyValue('token', createdInvitation.inviteToken)}
                >
                  {copiedField === 'token' ? (
                    <>
                      <CheckIcon className="size-4" aria-hidden="true" />
                      Tersalin
                    </>
                  ) : (
                    <>
                      <CopyIcon className="size-4" aria-hidden="true" />
                      Salin kode
                    </>
                  )}
                </Button>
              </div>
            </FormField>
          </div>
        ) : null}
      </NestedFormDrawer>
    </FormDrawer>
  )
}

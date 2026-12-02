import type { RoleDTO } from '@babehwash-laundry-beta/shared/auth'
import { defaultFullNameFromEmail, type MemberDTO } from '@babehwash-laundry-beta/shared/contracts'
import { createFileRoute } from '@tanstack/react-router'
import { PlusIcon, UsersIcon } from 'lucide-react'
import { RequireRole } from '@/components/auth/access'
import { PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ConfirmDeleteDialog, Dialog, FormDialogFooter } from '@/components/ui/dialog'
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
import {
  useCreateMemberForm,
  useEditMemberForm,
  useUsersSettings,
} from '@/hooks/domain/useUsersSettings'

export const Route = createFileRoute('/_app/settings/users')({
  head: () => ({ meta: [{ title: 'Pengguna · Babehwash Laundry Beta' }] }),
  component: UsersSettingsPage,
})

const ROLE_OPTIONS: readonly SelectOption<RoleDTO>[] = [
  { value: 'owner', label: 'Owner' },
  { value: 'admin', label: 'Admin' },
  { value: 'viewer', label: 'Viewer' },
]

const ROLE_LABEL: Record<RoleDTO, string> = {
  owner: 'Owner',
  admin: 'Admin',
  viewer: 'Viewer',
}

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

  const noticeBanner = notice ? (
    <StatusNotice tone={notice.tone} text={notice.text} onDismiss={dismissNotice} />
  ) : null

  let contentView
  if (isLoadingMembers) {
    contentView = <ResponsiveListSkeleton rows={4} columns={4} ariaLabel="Memuat daftar pengguna" />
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
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {memberList.map((member) => {
              const isSelf = member.userId === me.user.id
              const isLastOwner = member.role === 'owner' && ownerCount <= 1
              const displayName = member.fullName?.trim() || member.email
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
          <Button type="button" disabled={!organizationId} onClick={showCreateDialog}>
            <PlusIcon className="size-4" aria-hidden="true" />
            Tambah pengguna
          </Button>
        </PageHeader>
        {noticeBanner}
        {contentView}
      </div>

      <CreateMemberDialog
        open={isCreateDialogOpen}
        organizationId={organizationId}
        onOpenChange={changeCreateDialogOpen}
        onSaved={completeCreateMember}
      />
      <EditMemberDialog
        key={editingMember?.id ?? 'edit-closed'}
        organizationId={organizationId}
        member={editingMember}
        isLastOwner={editingIsLastOwner}
        onOpenChange={changeEditDialogOpen}
        onSaved={completeEditMember}
      />
      <ConfirmDeleteDialog
        open={removingMember !== null}
        loading={isRemovingMember}
        title="Hapus pengguna"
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
  onOpenChange,
  onSaved,
}: {
  open: boolean
  organizationId: string | null
  onOpenChange: (open: boolean) => void
  onSaved: (text: string) => void
}) {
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
    submitCreateMember,
    updateFullName,
    updateEmail,
    updatePassword,
    updateRole,
  } = useCreateMemberForm({
    organizationId,
    onOpenChange,
    onSaved,
  })

  const fullNamePlaceholder = defaultFullNameFromEmail(email) || 'Otomatis dari email jika kosong'
  const dialogFooter = (
    <FormDialogFooter
      formId="add-member-form"
      submitLabel="Simpan"
      loading={isPending}
      onCancel={() => changeDialogOpen(false)}
    />
  )

  return (
    <Dialog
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
        <FormErrorAlert message={errors.form} />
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
            placeholder={fullNamePlaceholder}
            disabled={isPending}
            onChange={(event) => updateFullName(event.target.value)}
          />
        </FormField>
        <FormField label="Email" htmlFor="member-email" required error={errors.email}>
          <Input
            id="member-email"
            type="email"
            value={email}
            autoComplete="email"
            disabled={isPending}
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
            disabled={isPending}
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
            disabled={isPending}
            ariaInvalid={Boolean(errors.role)}
            onValueChange={updateRole}
          />
        </FormField>
      </form>
    </Dialog>
  )
}

function EditMemberDialog({
  organizationId,
  member,
  isLastOwner,
  onOpenChange,
  onSaved,
}: {
  organizationId: string | null
  member: MemberDTO | null
  isLastOwner: boolean
  onOpenChange: (open: boolean) => void
  onSaved: (text: string) => void
}) {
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
    submitEditMember,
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

  const dialogTitle = member ? `Edit ${member.fullName?.trim() || member.email}` : 'Edit pengguna'
  const roleHelperText = isLastOwner ? 'Minimal harus ada satu owner di organisasi.' : undefined
  const dialogFooter = (
    <FormDialogFooter
      formId="edit-member-form"
      submitLabel="Simpan"
      loading={isPending}
      onCancel={() => onOpenChange(false)}
    />
  )

  return (
    <Dialog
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
        <FormErrorAlert message={errors.form} />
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
            disabled={isPending}
            onChange={(event) => updateFullName(event.target.value)}
          />
        </FormField>
        <FormField label="Email" htmlFor="member-edit-email" required error={errors.email}>
          <Input
            id="member-edit-email"
            type="email"
            value={email}
            autoComplete="email"
            disabled={isPending}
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
            disabled={isPending || isLastOwner}
            ariaInvalid={Boolean(errors.role)}
            onValueChange={updateRole}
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
            disabled={isPending}
            isPasswordVisible={isPasswordVisible}
            onTogglePasswordVisibility={togglePasswordVisibility}
            onChange={(event) => updatePassword(event.target.value)}
          />
        </FormField>
      </form>
    </Dialog>
  )
}

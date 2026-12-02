import { AVATAR_PRESET_LIST, avatarPresetPath } from '@babehwash-laundry-beta/shared/auth'
import { createFileRoute } from '@tanstack/react-router'
import { CheckIcon, LoaderCircleIcon, Trash2Icon, UploadIcon } from 'lucide-react'
import { PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { FormField } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/ui/password-input'
import { StatusNotice } from '@/components/ui/states'
import { UserAvatar } from '@/components/ui/user-avatar'
import { useProfileSettings } from '@/hooks/domain/useProfileSettings'
import { roleLabel } from '@/lib/access'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/_app/profile')({
  head: () => ({ meta: [{ title: 'Profil · Babehwash Laundry Beta' }] }),
  component: ProfilePage,
})

function ProfilePage() {
  const {
    me,
    role,
    organizationName,
    fileInputId,
    fileInputRef,
    avatarNotice,
    pendingPreset,
    isUploadingAvatar,
    isDeletingAvatar,
    isAvatarBusy,
    fullName,
    email,
    accountErrors,
    accountNotice,
    isSavingAccount,
    newPassword,
    confirmPassword,
    passwordErrors,
    passwordNotice,
    isSavingPassword,
    dismissAvatarNotice,
    dismissAccountNotice,
    dismissPasswordNotice,
    openAvatarFilePicker,
    selectPresetAvatar,
    uploadAvatarFile,
    removeCustomAvatar,
    updateFullName,
    updateEmail,
    updateNewPassword,
    updateConfirmPassword,
    saveAccountDetails,
    changeAccountPassword,
  } = useProfileSettings()

  const avatarNoticeBanner = avatarNotice ? (
    <StatusNotice
      tone={avatarNotice.tone}
      text={avatarNotice.text}
      detail={avatarNotice.detail}
      onDismiss={dismissAvatarNotice}
    />
  ) : null

  const uploadButtonIcon = isUploadingAvatar ? null : (
    <UploadIcon className="size-4" aria-hidden="true" />
  )
  const uploadButtonLabel = isUploadingAvatar ? 'Mengunggah...' : 'Unggah foto'

  const deleteAvatarIcon = isDeletingAvatar ? null : (
    <Trash2Icon className="size-4" aria-hidden="true" />
  )
  const deleteAvatarLabel = isDeletingAvatar ? 'Menghapus...' : 'Hapus foto custom'

  const deleteAvatarButton = me.user.hasCustomAvatar ? (
    <Button
      type="button"
      variant="outline"
      loading={isDeletingAvatar}
      disabled={isAvatarBusy}
      onClick={() => void removeCustomAvatar()}
    >
      {deleteAvatarIcon}
      {deleteAvatarLabel}
    </Button>
  ) : null

  const avatarHelperText = me.user.hasCustomAvatar
    ? 'Foto custom sedang ditampilkan di seluruh aplikasi.'
    : 'PDF, JPG, PNG, WEBP · Maks. 2 MB'

  const customAvatarHint = me.user.hasCustomAvatar ? (
    <p className="text-sm text-muted-foreground">
      Hapus foto custom di atas untuk menampilkan logo preset.
    </p>
  ) : null

  const accountNoticeBanner = accountNotice ? (
    <StatusNotice
      tone={accountNotice.tone}
      text={accountNotice.text}
      detail={accountNotice.detail}
      onDismiss={dismissAccountNotice}
    />
  ) : null

  const saveAccountLabel = isSavingAccount ? 'Menyimpan...' : 'Simpan perubahan'

  const passwordNoticeBanner = passwordNotice ? (
    <StatusNotice
      tone={passwordNotice.tone}
      text={passwordNotice.text}
      detail={passwordNotice.detail}
      onDismiss={dismissPasswordNotice}
    />
  ) : null

  const savePasswordLabel = isSavingPassword ? 'Menyimpan...' : 'Ubah kata sandi'

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <PageHeader
        title="Profil"
        description="Kelola avatar, detail akun, dan kata sandi untuk akun Anda."
      />

      <Card>
        <CardHeader>
          <CardTitle>Avatar</CardTitle>
          <CardDescription>
            Pilih salah satu logo preset atau unggah foto Anda sendiri.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          {avatarNoticeBanner}

          <div className="flex items-center gap-4">
            <UserAvatar
              size="xl"
              avatarUrl={me.user.avatarUrl}
              avatarPreset={me.user.avatarPreset}
              hasCustomAvatar={me.user.hasCustomAvatar}
              fullName={me.user.fullName}
              email={me.user.email}
            />
            <div className="flex flex-col items-start gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  id={fileInputId}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  tabIndex={-1}
                  disabled={isAvatarBusy}
                  aria-label="Unggah foto custom"
                  className="sr-only"
                  onChange={(event) => void uploadAvatarFile(event)}
                />
                <Button
                  type="button"
                  variant="outline"
                  loading={isUploadingAvatar}
                  disabled={isAvatarBusy}
                  onClick={openAvatarFilePicker}
                >
                  {uploadButtonIcon}
                  {uploadButtonLabel}
                </Button>
                {deleteAvatarButton}
              </div>
              <p className="text-sm leading-relaxed text-muted-foreground">{avatarHelperText}</p>
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-foreground">Pilihan logo preset</p>
              {customAvatarHint}
            </div>
            <div
              role="group"
              aria-label="Daftar logo preset avatar"
              className="grid grid-cols-5 gap-3 sm:grid-cols-8 md:grid-cols-[repeat(auto-fill,minmax(3.75rem,1fr))]"
            >
              {AVATAR_PRESET_LIST.map((preset, index) => {
                const isSelectedPreset = me.user.avatarPreset === preset
                const isActive = !me.user.hasCustomAvatar && isSelectedPreset
                const isSavingThis = pendingPreset === preset

                const presetBorderClass = isActive
                  ? 'border-primary ring-2 ring-primary ring-offset-2 ring-offset-background'
                  : isSelectedPreset
                    ? 'border-foreground/40 hover:border-foreground/60'
                    : 'border-border hover:border-foreground/40'

                let statusBadge = null
                if (isSavingThis) {
                  statusBadge = (
                    <span className="absolute inset-0 flex items-center justify-center rounded-full bg-background/70">
                      <LoaderCircleIcon
                        className="size-4 animate-spin text-foreground"
                        aria-hidden="true"
                      />
                    </span>
                  )
                } else if (isActive) {
                  statusBadge = (
                    <span className="absolute -right-1 -bottom-1 z-10 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm ring-2 ring-background">
                      <CheckIcon className="size-3.5" aria-hidden="true" />
                    </span>
                  )
                }

                return (
                  <button
                    key={preset}
                    type="button"
                    disabled={isAvatarBusy}
                    aria-label={`Pilih logo preset ${index + 1}`}
                    aria-pressed={isActive}
                    className={cn(
                      'relative flex aspect-square min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-full border bg-accent transition-all focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60',
                      presetBorderClass,
                    )}
                    onClick={() => void selectPresetAvatar(preset)}
                  >
                    <img
                      src={avatarPresetPath(preset)}
                      alt={`Logo preset ${index + 1}`}
                      className="size-full rounded-full object-cover"
                    />
                    {statusBadge}
                  </button>
                )
              })}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Detail akun</CardTitle>
          <CardDescription>
            Perbarui nama lengkap dan alamat email yang terhubung ke akun Anda.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          {accountNoticeBanner}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-border bg-muted/40 px-4 py-3">
              <p className="text-sm font-medium text-muted-foreground">Peran</p>
              <p className="mt-0.5 text-sm font-semibold text-foreground">{roleLabel(role)}</p>
            </div>
            <div className="rounded-xl border border-border bg-muted/40 px-4 py-3">
              <p className="text-sm font-medium text-muted-foreground">Organisasi</p>
              <p className="mt-0.5 truncate text-sm font-semibold text-foreground">
                {organizationName}
              </p>
            </div>
          </div>

          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => void saveAccountDetails(event)}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Nama lengkap" required error={accountErrors.fullName}>
                <Input
                  value={fullName}
                  autoComplete="name"
                  maxLength={120}
                  placeholder="Nama lengkap Anda"
                  disabled={isSavingAccount}
                  onChange={(event) => updateFullName(event.target.value)}
                />
              </FormField>

              <FormField label="Email" required error={accountErrors.email}>
                <Input
                  type="email"
                  value={email}
                  autoComplete="email"
                  placeholder="nama@perusahaan.com"
                  disabled={isSavingAccount}
                  onChange={(event) => updateEmail(event.target.value)}
                />
              </FormField>
            </div>

            <div className="flex justify-end pt-1">
              <Button type="submit" loading={isSavingAccount}>
                {saveAccountLabel}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Keamanan</CardTitle>
          <CardDescription>
            Gunakan kata sandi baru minimal 8 karakter untuk menjaga keamanan akun.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          {passwordNoticeBanner}

          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => void changeAccountPassword(event)}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                label="Kata sandi baru"
                required
                helperText="Minimal 8 karakter."
                error={passwordErrors.newPassword}
              >
                <PasswordInput
                  value={newPassword}
                  autoComplete="new-password"
                  placeholder="Masukkan kata sandi baru"
                  disabled={isSavingPassword}
                  onChange={(event) => updateNewPassword(event.target.value)}
                />
              </FormField>

              <FormField
                label="Konfirmasi kata sandi"
                required
                error={passwordErrors.confirmPassword}
              >
                <PasswordInput
                  value={confirmPassword}
                  autoComplete="new-password"
                  placeholder="Ulangi kata sandi baru"
                  disabled={isSavingPassword}
                  onChange={(event) => updateConfirmPassword(event.target.value)}
                />
              </FormField>
            </div>

            <div className="flex justify-end pt-1">
              <Button type="submit" loading={isSavingPassword}>
                {savePasswordLabel}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}

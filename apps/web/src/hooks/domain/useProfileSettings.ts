import type { AvatarPresetIdDTO, MeResponseDTO } from '@babehwash-laundry-beta/shared/auth'
import { useQueryClient } from '@tanstack/react-query'
import { useId, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { z } from 'zod/v4-mini'
import type { StatusNoticeTone } from '@/components/ui/states'
import {
  useDeleteProfileAvatar,
  useUpdateProfile,
  useUploadProfileAvatar,
} from '@/hooks/api/useUpdateProfile'
import { activeMembership, activeRole, routeAccess } from '@/lib/access'
import { updateAuthEmail, updateAuthPassword } from '@/lib/auth-client'
import { meQueryOptions } from '@/lib/me'
import { useAppProfile } from '@/lib/use-app-profile'
import { profileStore } from '@/stores/profile'
import { toast } from '@/stores/toast'

export type ProfileNoticeState = {
  tone: StatusNoticeTone
  text: string
  detail?: string
}

export type ProfileAccountFormErrors = {
  fullName?: string
  email?: string
}

export type ProfilePasswordFormErrors = {
  newPassword?: string
  confirmPassword?: string
}

const EmailInputSchema = z.email()

function resolveErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message.trim().length > 0 ? error.message : fallback
}

/** Manages avatar, account identity, and password updates for `/profile`. */
export function useProfileSettings() {
  const { me, role } = useAppProfile()
  const queryClient = useQueryClient()
  const fileInputId = useId()
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const { mutateAsync: submitProfileUpdate } = useUpdateProfile()
  const { mutateAsync: submitAvatarUpload } = useUploadProfileAvatar()
  const { mutateAsync: submitAvatarDelete } = useDeleteProfileAvatar()

  const organizationName = activeMembership(me)?.organizationName ?? 'Tanpa organisasi'

  const [avatarNotice, setAvatarNotice] = useState<ProfileNoticeState | null>(null)
  const [pendingPreset, setPendingPreset] = useState<AvatarPresetIdDTO | null>(null)
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false)
  const [isDeletingAvatar, setIsDeletingAvatar] = useState(false)

  const [fullName, setFullName] = useState(me.user.fullName ?? '')
  const [email, setEmail] = useState(me.user.email)
  const [accountErrors, setAccountErrors] = useState<ProfileAccountFormErrors>({})
  const [accountNotice, setAccountNotice] = useState<ProfileNoticeState | null>(null)
  const [isSavingAccount, setIsSavingAccount] = useState(false)

  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [passwordErrors, setPasswordErrors] = useState<ProfilePasswordFormErrors>({})
  const [passwordNotice, setPasswordNotice] = useState<ProfileNoticeState | null>(null)
  const [isSavingPassword, setIsSavingPassword] = useState(false)

  const [prevUserIdentity, setPrevUserIdentity] = useState(
    () => `${me.user.email}\0${me.user.fullName ?? ''}`,
  )
  const currentUserIdentity = `${me.user.email}\0${me.user.fullName ?? ''}`
  if (currentUserIdentity !== prevUserIdentity) {
    setPrevUserIdentity(currentUserIdentity)
    setFullName(me.user.fullName ?? '')
    setEmail(me.user.email)
  }

  const isAvatarBusy = pendingPreset !== null || isUploadingAvatar || isDeletingAvatar

  function syncProfileState(updatedMe: MeResponseDTO) {
    queryClient.setQueryData(meQueryOptions().queryKey, updatedMe)
    void queryClient.invalidateQueries({ queryKey: ['me'] })
    const nextRole = activeRole(updatedMe)
    profileStore.current.set({
      me: updatedMe,
      role: nextRole,
      access: routeAccess(nextRole, '/profile'),
    })
  }

  function openAvatarFilePicker() {
    fileInputRef.current?.click()
  }

  async function selectPresetAvatar(preset: AvatarPresetIdDTO) {
    if (isAvatarBusy) return
    setPendingPreset(preset)
    setAvatarNotice(null)
    try {
      const updatedMe = await submitProfileUpdate({ avatarPreset: preset })
      syncProfileState(updatedMe)
      const presetMessage = updatedMe.user.hasCustomAvatar
        ? 'Logo preset cadangan diperbarui.'
        : 'Logo preset berhasil diperbarui.'
      setAvatarNotice({
        tone: 'ok',
        text: presetMessage,
        detail: updatedMe.user.hasCustomAvatar
          ? 'Hapus foto custom jika Anda ingin menampilkan logo preset ini.'
          : undefined,
      })
      toast.success(presetMessage)
    } catch (error) {
      const message = resolveErrorMessage(error, 'Gagal memperbarui logo preset.')
      setAvatarNotice({
        tone: 'error',
        text: message,
      })
      toast.error(message)
    } finally {
      setPendingPreset(null)
    }
  }

  async function uploadAvatarFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    setIsUploadingAvatar(true)
    setAvatarNotice(null)
    try {
      const updatedMe = await submitAvatarUpload({ file })
      syncProfileState(updatedMe)
      setAvatarNotice({
        tone: 'ok',
        text: 'Foto profil berhasil diunggah.',
      })
      toast.success('Foto profil berhasil diunggah.')
    } catch (error) {
      const message = resolveErrorMessage(error, 'Gagal mengunggah foto profil.')
      setAvatarNotice({
        tone: 'error',
        text: message,
      })
      toast.error(message)
    } finally {
      setIsUploadingAvatar(false)
    }
  }

  async function removeCustomAvatar() {
    if (isAvatarBusy) return
    setIsDeletingAvatar(true)
    setAvatarNotice(null)
    try {
      const updatedMe = await submitAvatarDelete()
      syncProfileState(updatedMe)
      setAvatarNotice({
        tone: 'ok',
        text: 'Foto custom dihapus.',
        detail: 'Avatar profil kembali menggunakan logo preset.',
      })
      toast.success('Foto custom dihapus.')
    } catch (error) {
      const message = resolveErrorMessage(error, 'Gagal menghapus foto custom.')
      setAvatarNotice({
        tone: 'error',
        text: message,
      })
      toast.error(message)
    } finally {
      setIsDeletingAvatar(false)
    }
  }

  async function saveAccountDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const trimmedName = fullName.trim()
    const trimmedEmail = email.trim().toLowerCase()
    const nextErrors: ProfileAccountFormErrors = {}

    if (trimmedName.length === 0) {
      nextErrors.fullName = 'Nama lengkap wajib diisi.'
    } else if (trimmedName.length > 120) {
      nextErrors.fullName = 'Nama lengkap maksimal 120 karakter.'
    }

    if (trimmedEmail.length === 0) {
      nextErrors.email = 'Email wajib diisi.'
    } else if (!EmailInputSchema.safeParse(trimmedEmail).success) {
      nextErrors.email = 'Format email tidak valid.'
    }

    if (nextErrors.fullName || nextErrors.email) {
      setAccountErrors(nextErrors)
      return
    }

    setIsSavingAccount(true)
    setAccountErrors({})
    setAccountNotice(null)

    try {
      const emailChanged = trimmedEmail !== me.user.email.trim().toLowerCase()
      let requiresConfirmation = false

      if (emailChanged) {
        const authResult = await updateAuthEmail(trimmedEmail)
        requiresConfirmation = authResult.requiresConfirmation
      }

      const updatedMe = await submitProfileUpdate({
        fullName: trimmedName,
        email: trimmedEmail,
      })
      syncProfileState(updatedMe)

      const accountMessage = requiresConfirmation
        ? 'Detail akun disimpan.'
        : 'Detail akun berhasil diperbarui.'
      setAccountNotice(
        requiresConfirmation
          ? {
              tone: 'ok',
              text: accountMessage,
              detail:
                'Tautan konfirmasi telah dikirim ke email baru Anda. Buka tautan tersebut untuk menyelesaikan perubahan email.',
            }
          : {
              tone: 'ok',
              text: accountMessage,
            },
      )
      toast.success(accountMessage)
    } catch (error) {
      const message = resolveErrorMessage(error, 'Gagal menyimpan detail akun.')
      setAccountNotice({
        tone: 'error',
        text: message,
      })
      toast.error(message)
    } finally {
      setIsSavingAccount(false)
    }
  }

  async function changeAccountPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const nextErrors: ProfilePasswordFormErrors = {}
    if (newPassword.length < 8) {
      nextErrors.newPassword = 'Kata sandi baru minimal 8 karakter.'
    }
    if (confirmPassword !== newPassword) {
      nextErrors.confirmPassword = 'Konfirmasi kata sandi tidak cocok.'
    }

    if (nextErrors.newPassword || nextErrors.confirmPassword) {
      setPasswordErrors(nextErrors)
      return
    }

    setIsSavingPassword(true)
    setPasswordErrors({})
    setPasswordNotice(null)

    try {
      await updateAuthPassword(newPassword)
      setNewPassword('')
      setConfirmPassword('')
      setPasswordNotice({
        tone: 'ok',
        text: 'Kata sandi berhasil diperbarui.',
      })
      toast.success('Kata sandi berhasil diperbarui.')
    } catch (error) {
      const message = resolveErrorMessage(error, 'Gagal memperbarui kata sandi.')
      setPasswordNotice({
        tone: 'error',
        text: message,
      })
      toast.error(message)
    } finally {
      setIsSavingPassword(false)
    }
  }

  return {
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
    dismissAvatarNotice: () => setAvatarNotice(null),
    dismissAccountNotice: () => setAccountNotice(null),
    dismissPasswordNotice: () => setPasswordNotice(null),
    openAvatarFilePicker,
    selectPresetAvatar,
    uploadAvatarFile,
    removeCustomAvatar,
    updateFullName: (value: string) => {
      setFullName(value)
      setAccountErrors((prev) => ({ ...prev, fullName: undefined }))
    },
    updateEmail: (value: string) => {
      setEmail(value)
      setAccountErrors((prev) => ({ ...prev, email: undefined }))
    },
    updateNewPassword: (value: string) => {
      setNewPassword(value)
      setPasswordErrors((prev) => ({ ...prev, newPassword: undefined }))
    },
    updateConfirmPassword: (value: string) => {
      setConfirmPassword(value)
      setPasswordErrors((prev) => ({ ...prev, confirmPassword: undefined }))
    },
    saveAccountDetails,
    changeAccountPassword,
  }
}

import type { RoleDTO } from '@babehwash-laundry-beta/shared/auth'
import type { MemberDTO } from '@babehwash-laundry-beta/shared/contracts'
import { useState, type FormEvent } from 'react'
import type { StatusNoticeTone } from '@/components/ui/states'
import { useCreateMember } from '@/hooks/api/useCreateMember'
import { useDeleteMember } from '@/hooks/api/useDeleteMember'
import { useMemberList } from '@/hooks/api/useMemberList'
import { useUpdateMember } from '@/hooks/api/useUpdateMember'
import {
  validateMemberCreate,
  validateMemberUpdate,
  type MemberCreateErrors,
  type MemberEditErrors,
} from '@/lib/members'
import { useAppProfile } from '@/lib/use-app-profile'
import { ApiClientRequestError } from '@/services/http'
import { toast } from '@/stores/toast'

export type MemberNoticeState = {
  tone: StatusNoticeTone
  text: string
}

export type MemberFormErrors = MemberCreateErrors & MemberEditErrors

function buildErrorNotice(error: unknown, fallback: string): MemberNoticeState {
  return {
    tone: 'error',
    text: error instanceof ApiClientRequestError ? error.message : fallback,
  }
}

function mapMemberApiError(error: unknown, fallback: string): MemberFormErrors {
  const message = error instanceof ApiClientRequestError ? error.message : fallback
  const lower = message.toLowerCase()
  if (lower.includes('owner')) return { role: message }
  if ((error instanceof ApiClientRequestError && error.status === 409) || lower.includes('email')) {
    return { email: message }
  }
  if (lower.includes('sandi') || lower.includes('password')) return { password: message }
  if (lower.includes('nama')) return { fullName: message }
  if (lower.includes('peran') || lower.includes('role')) return { role: message }
  return { form: message }
}

/** Manages organization member list state, dialogs, and removal for `/settings/users`. */
export function useUsersSettings() {
  const { role, me } = useAppProfile()
  const organizationId = me.activeOrganizationId

  const {
    data: memberList = [],
    isPending: isLoadingMembers,
    isError: isMembersError,
    error: membersError,
    refetch: refetchMembers,
  } = useMemberList({ organizationId })
  const { mutateAsync: deleteMember } = useDeleteMember()

  const [notice, setNotice] = useState<MemberNoticeState | null>(null)
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false)
  const [editingMember, setEditingMember] = useState<MemberDTO | null>(null)
  const [removingMember, setRemovingMember] = useState<MemberDTO | null>(null)
  const [isRemovingMember, setIsRemovingMember] = useState(false)

  const ownerCount = memberList.filter((member) => member.role === 'owner').length
  const editingIsLastOwner =
    editingMember !== null && editingMember.role === 'owner' && ownerCount <= 1
  const membersErrorMessage =
    isMembersError && membersError instanceof Error
      ? membersError.message
      : 'Daftar pengguna gagal dimuat.'

  function showCreateDialog() {
    setIsCreateDialogOpen(true)
  }

  function hideCreateDialog() {
    setIsCreateDialogOpen(false)
  }

  function changeCreateDialogOpen(nextOpen: boolean) {
    setIsCreateDialogOpen(nextOpen)
  }

  function showEditDialog(member: MemberDTO) {
    setEditingMember(member)
  }

  function hideEditDialog() {
    setEditingMember(null)
  }

  function changeEditDialogOpen(nextOpen: boolean) {
    if (!nextOpen) setEditingMember(null)
  }

  function showRemoveDialog(member: MemberDTO) {
    setRemovingMember(member)
  }

  function changeRemoveDialogOpen(nextOpen: boolean) {
    if (!nextOpen && !isRemovingMember) setRemovingMember(null)
  }

  function completeCreateMember(text: string) {
    setNotice({ tone: 'ok', text })
    toast.success(text)
    setIsCreateDialogOpen(false)
  }

  function completeEditMember(text: string) {
    setNotice({ tone: 'ok', text })
    toast.success(text)
    setEditingMember(null)
  }

  async function confirmRemoveMember() {
    if (!removingMember) return
    setIsRemovingMember(true)
    try {
      await deleteMember({ membershipId: removingMember.id, organizationId })
      setNotice({ tone: 'ok', text: 'Pengguna dihapus' })
      toast.success('Pengguna dihapus')
      setRemovingMember(null)
    } catch (error) {
      const errorNotice = buildErrorNotice(error, 'Pengguna gagal dihapus')
      setRemovingMember(null)
      setNotice(errorNotice)
      toast.error(errorNotice.text)
    } finally {
      setIsRemovingMember(false)
    }
  }

  return {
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
    dismissNotice: () => setNotice(null),
    showCreateDialog,
    hideCreateDialog,
    changeCreateDialogOpen,
    showEditDialog,
    hideEditDialog,
    changeEditDialogOpen,
    showRemoveDialog,
    changeRemoveDialogOpen,
    completeCreateMember,
    completeEditMember,
    confirmRemoveMember,
  }
}

/** Manages form state, validation, and creation for the add-member dialog. */
export function useCreateMemberForm({
  organizationId,
  onOpenChange,
  onSaved,
}: {
  organizationId: string | null
  onOpenChange: (open: boolean) => void
  onSaved: (text: string) => void
}) {
  const { mutateAsync: createMember } = useCreateMember()
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [isPasswordVisible, setIsPasswordVisible] = useState(false)
  const [roleValue, setRoleValue] = useState<RoleDTO>('viewer')
  const [errors, setErrors] = useState<MemberFormErrors>({})
  const [isPending, setIsPending] = useState(false)

  function changeDialogOpen(nextOpen: boolean) {
    if (!nextOpen) {
      setFullName('')
      setEmail('')
      setPassword('')
      setIsPasswordVisible(false)
      setRoleValue('viewer')
      setErrors({})
    }
    onOpenChange(nextOpen)
  }

  async function submitCreateMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const parsed = validateMemberCreate({ fullName, email, password, role: roleValue })
    if (!parsed.ok) {
      setErrors(parsed.errors)
      return
    }
    setIsPending(true)
    setErrors({})
    try {
      await createMember({
        params: { organizationId },
        body: parsed.value,
      })
      setFullName('')
      setEmail('')
      setPassword('')
      setIsPasswordVisible(false)
      setRoleValue('viewer')
      setErrors({})
      onSaved('Pengguna ditambahkan')
    } catch (error) {
      const fieldErrors = mapMemberApiError(error, 'Pengguna gagal ditambahkan')
      setErrors(fieldErrors)
      toast.error(
        error instanceof ApiClientRequestError ? error.message : 'Pengguna gagal ditambahkan',
      )
    } finally {
      setIsPending(false)
    }
  }

  return {
    fullName,
    email,
    password,
    isPasswordVisible,
    roleValue,
    errors,
    isPending,
    togglePasswordVisibility: () => setIsPasswordVisible((prev) => !prev),
    changeDialogOpen,
    submitCreateMember,
    updateFullName: (value: string) => {
      setFullName(value)
      setErrors((prev) => ({ ...prev, fullName: undefined, form: undefined }))
    },
    updateEmail: (value: string) => {
      setEmail(value)
      setErrors((prev) => ({ ...prev, email: undefined, form: undefined }))
    },
    updatePassword: (value: string) => {
      setPassword(value)
      setErrors((prev) => ({ ...prev, password: undefined, form: undefined }))
    },
    updateRole: (value: RoleDTO) => {
      setRoleValue(value)
      setErrors((prev) => ({ ...prev, role: undefined, form: undefined }))
    },
  }
}

/** Manages form state, validation, and updates for the edit-member dialog. */
export function useEditMemberForm({
  organizationId,
  member,
  onOpenChange,
  onSaved,
}: {
  organizationId: string | null
  member: MemberDTO | null
  onOpenChange: (open: boolean) => void
  onSaved: (text: string) => void
}) {
  const { mutateAsync: updateMember } = useUpdateMember()
  const [fullName, setFullName] = useState(member?.fullName ?? '')
  const [email, setEmail] = useState(member?.email ?? '')
  const [roleValue, setRoleValue] = useState<RoleDTO>(member?.role ?? 'viewer')
  const [password, setPassword] = useState('')
  const [isPasswordVisible, setIsPasswordVisible] = useState(false)
  const [errors, setErrors] = useState<MemberEditErrors>({})
  const [isPending, setIsPending] = useState(false)
  const resetKey = member?.id ?? null
  const [prevResetKey, setPrevResetKey] = useState<string | null>(resetKey)
  if (resetKey !== prevResetKey) {
    setPrevResetKey(resetKey)
    if (resetKey !== null && member) {
      setFullName(member.fullName ?? '')
      setEmail(member.email ?? '')
      setRoleValue(member.role ?? 'viewer')
      setPassword('')
      setIsPasswordVisible(false)
      setErrors({})
    }
  }

  function changeDialogOpen(nextOpen: boolean) {
    if (!isPending) onOpenChange(nextOpen)
  }

  async function submitEditMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!member) return
    const parsed = validateMemberUpdate(
      { fullName, email, password, role: roleValue },
      { fullName: member.fullName, email: member.email, role: member.role },
    )
    if (!parsed.ok) {
      setErrors(parsed.errors)
      return
    }
    setIsPending(true)
    setErrors({})
    try {
      await updateMember({
        params: { membershipId: member.id, organizationId },
        body: parsed.value,
      })
      onSaved('Data pengguna diperbarui')
    } catch (error) {
      const fieldErrors = mapMemberApiError(error, 'Data pengguna gagal diperbarui')
      setErrors(fieldErrors)
      toast.error(
        error instanceof ApiClientRequestError ? error.message : 'Data pengguna gagal diperbarui',
      )
    } finally {
      setIsPending(false)
    }
  }

  return {
    fullName,
    email,
    roleValue,
    password,
    isPasswordVisible,
    errors,
    isPending,
    togglePasswordVisibility: () => setIsPasswordVisible((prev) => !prev),
    changeDialogOpen,
    submitEditMember,
    updateFullName: (value: string) => {
      setFullName(value)
      setErrors((prev) => ({ ...prev, fullName: undefined, form: undefined }))
    },
    updateEmail: (value: string) => {
      setEmail(value)
      setErrors((prev) => ({ ...prev, email: undefined, form: undefined }))
    },
    updateRole: (value: RoleDTO) => {
      setRoleValue(value)
      setErrors((prev) => ({ ...prev, role: undefined, form: undefined }))
    },
    updatePassword: (value: string) => {
      setPassword(value)
      setErrors((prev) => ({ ...prev, password: undefined, form: undefined }))
    },
  }
}

import type { MeResponseDTO, RoleDTO } from '@babehwash-laundry-beta/shared/auth'
import {
  CreateOrganizationInputSchema,
  type InvitationSummary,
} from '@babehwash-laundry-beta/shared/contracts'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useRouter } from '@tanstack/react-router'
import {
  Building2Icon,
  LogOutIcon,
  MailCheckIcon,
  RefreshCwIcon,
  ShieldAlertIcon,
} from 'lucide-react'
import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { FormErrorAlert, FormField } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { can, roleLabel, type AppAction } from '@/lib/access'
import { signOut } from '@/lib/auth-client'
import { formatShortDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import {
  acceptInvitation,
  createOrganization,
  extractInviteToken,
  myInvitationsQueryOptions,
  refreshActiveSessionProfile,
  switchActiveOrganization,
} from '@/lib/organizations'
import { useOptionalAppProfile } from '@/lib/use-app-profile'
import { profileStore } from '@/stores/profile'
import { toast } from '@/stores/toast'

export function Can({
  role,
  action,
  children,
}: {
  role: RoleDTO | null
  action: AppAction
  children: ReactNode
}) {
  if (!can(role, action)) return null
  return children
}

export function RequireRole({
  role,
  action,
  children,
  allowedRoles,
}: {
  role: RoleDTO | null
  action?: AppAction
  allowedRoles?: readonly RoleDTO[]
  children: ReactNode
}) {
  if (allowedRoles && role && !allowedRoles.includes(role)) {
    return <Forbidden />
  }
  if (action && !can(role, action)) return <Forbidden />
  if (!action && !allowedRoles) return <Forbidden />
  return children
}

export function RequireAnyRole({
  role,
  roles,
  children,
}: {
  role: RoleDTO | null
  roles: readonly RoleDTO[]
  children: ReactNode
}) {
  if (!role || !roles.includes(role)) return <Forbidden />
  return children
}

function validateOrgNameInput(value: string): string | undefined {
  const parsed = CreateOrganizationInputSchema.safeParse({ name: value })
  if (parsed.success) return undefined
  return parsed.error.issues[0]?.message ?? 'Masukkan nama organisasi'
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback
}

function PendingInvitationsList({
  isPending,
  isError,
  error,
  userEmail,
  invitations,
  acceptingInvitationId,
  isBusy,
  onRetry,
  onAccept,
}: {
  isPending: boolean
  isError: boolean
  error: unknown
  userEmail: string | null
  invitations: InvitationSummary[]
  acceptingInvitationId: string | null
  isBusy: boolean
  onRetry: () => void
  onAccept: (invitation: InvitationSummary) => void
}) {
  if (isPending) {
    return (
      <div
        role="status"
        aria-label="Memuat daftar undangan"
        aria-busy="true"
        className="space-y-2.5"
      >
        <Skeleton className="h-18 w-full rounded-xl" />
        <Skeleton className="h-18 w-full rounded-xl" />
      </div>
    )
  }

  if (isError) {
    return (
      <div
        role="alert"
        className="flex flex-col gap-3 rounded-xl border border-destructive/30 bg-destructive-soft p-4 text-sm text-destructive sm:flex-row sm:items-center sm:justify-between"
      >
        <p className="font-medium">{errorMessage(error, 'Gagal memuat undangan.')}</p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-11 shrink-0 border-destructive/30 bg-card text-destructive hover:bg-card"
          onClick={onRetry}
        >
          <RefreshCwIcon className="size-4" aria-hidden="true" />
          Coba lagi
        </Button>
      </div>
    )
  }

  if (invitations.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border/80 bg-muted/30 px-4 py-3.5 text-sm text-muted-foreground">
        Belum ada undangan tertunda untuk {userEmail ?? 'email ini'}.
      </div>
    )
  }

  return (
    <ul className="space-y-2.5">
      {invitations.map((invitation) => {
        const isAccepting = acceptingInvitationId === invitation.id
        return (
          <li
            key={invitation.id}
            className="flex flex-col gap-3 rounded-xl border border-border bg-background p-3.5 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="truncate text-sm font-semibold text-foreground">
                  {invitation.organizationName}
                </p>
                <Badge variant="muted">{roleLabel(invitation.role)}</Badge>
              </div>
              <p className="text-sm text-muted-foreground">
                {invitation.invitedByName
                  ? `Dari ${invitation.invitedByName} · Berlaku s.d. ${formatShortDate(invitation.expiresAt)}`
                  : `Berlaku s.d. ${formatShortDate(invitation.expiresAt)}`}
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              loading={isAccepting}
              disabled={isBusy && !isAccepting}
              className="w-full shrink-0 sm:w-auto"
              onClick={() => onAccept(invitation)}
            >
              {isAccepting ? 'Bergabung...' : 'Terima'}
            </Button>
          </li>
        )
      })}
    </ul>
  )
}

function ExistingMembershipsCard({
  memberships,
  switchingOrgId,
  isBusy,
  onSwitch,
}: {
  memberships: MeResponseDTO['memberships']
  switchingOrgId: string | null
  isBusy: boolean
  onSwitch: (organizationId: string) => void
}) {
  if (memberships.length === 0) return null

  return (
    <Card className="p-5 sm:p-6">
      <div className="space-y-3">
        <h2 className="font-display text-base font-bold tracking-[-0.015em] text-foreground">
          Pilih organisasi Anda
        </h2>
        <div className="flex flex-wrap gap-2.5">
          {memberships.map((membership) => {
            const isSwitching = switchingOrgId === membership.organizationId
            return (
              <Button
                key={membership.organizationId}
                type="button"
                variant="outline"
                loading={isSwitching}
                disabled={isBusy && !isSwitching}
                onClick={() => onSwitch(membership.organizationId)}
              >
                <span>{membership.organizationName}</span>
                <Badge variant="muted">{roleLabel(membership.role)}</Badge>
              </Button>
            )
          })}
        </div>
      </div>
    </Card>
  )
}

function OrganizationOnboardingHeader({
  standalone,
  userEmail,
  signingOut,
  isBusy,
  onSignOut,
}: {
  standalone: boolean
  userEmail: string | null
  signingOut: boolean
  isBusy: boolean
  onSignOut: () => void
}) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0 space-y-1">
        <h1 className="font-display text-2xl font-bold tracking-[-0.02em] text-foreground">
          Mulai dengan organisasi
        </h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Buat organisasi baru sebagai pemilik atau bergabung lewat undangan tim.
        </p>
        {!standalone && userEmail ? (
          <p className="text-sm text-muted-foreground">
            Masuk sebagai <span className="font-medium text-foreground">{userEmail}</span>
          </p>
        ) : null}
      </div>
      {standalone ? null : (
        <Button
          type="button"
          variant="outline"
          loading={signingOut}
          disabled={isBusy && !signingOut}
          className="w-full shrink-0 sm:w-auto"
          onClick={onSignOut}
        >
          <LogOutIcon className="size-4" aria-hidden="true" />
          Keluar
        </Button>
      )}
    </div>
  )
}

function CreateOrganizationCard({
  orgInputId,
  orgName,
  orgNameError,
  createFormError,
  creatingOrg,
  isBusy,
  onSubmit,
  onOrgNameChange,
  onOrgNameBlur,
}: {
  orgInputId: string
  orgName: string
  orgNameError: string | undefined
  createFormError: string | null
  creatingOrg: boolean
  isBusy: boolean
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  onOrgNameChange: (value: string) => void
  onOrgNameBlur: () => void
}) {
  return (
    <Card className="flex flex-col p-6 sm:p-7">
      <div className="mb-4 flex size-11 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
        <Building2Icon aria-hidden="true" className="size-5" />
      </div>
      <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-foreground">
        Buat organisasi baru
      </h2>
      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
        Untuk pemilik usaha yang ingin mengelola outlet, layanan, dan anggota tim.
      </p>

      <form noValidate className="mt-5 flex flex-1 flex-col gap-4" onSubmit={onSubmit}>
        <FormErrorAlert message={createFormError} />
        <FormField label="Nama organisasi" htmlFor={orgInputId} required error={orgNameError}>
          <Input
            id={orgInputId}
            name="organizationName"
            value={orgName}
            placeholder="Mis. Babehwash Laundry Pusat"
            maxLength={120}
            required
            disabled={isBusy}
            onBlur={onOrgNameBlur}
            onChange={(event) => onOrgNameChange(event.target.value)}
          />
        </FormField>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Anda akan langsung menjadi Owner dan bisa menambah outlet serta anggota tim setelah ini.
        </p>
        <div className="mt-auto pt-2">
          <Button
            type="submit"
            variant="default"
            loading={creatingOrg}
            disabled={isBusy && !creatingOrg}
            className="w-full sm:w-auto"
          >
            {creatingOrg ? 'Membuat organisasi...' : 'Buat organisasi'}
          </Button>
        </div>
      </form>
    </Card>
  )
}

/** 2-path onboarding view shown when the signed-in user has no active organization. */
export function NoOrganizationAccess({
  me: meProp,
  standalone = false,
}: {
  me?: MeResponseDTO
  standalone?: boolean
} = {}) {
  const profile = useOptionalAppProfile()
  const navigate = useNavigate()
  const router = useRouter()
  const queryClient = useQueryClient()
  const me = meProp ?? profile?.me

  const [orgName, setOrgName] = useState('')
  const [orgNameError, setOrgNameError] = useState<string | undefined>()
  const [createFormError, setCreateFormError] = useState<string | null>(null)
  const [creatingOrg, setCreatingOrg] = useState(false)

  const [tokenInput, setTokenInput] = useState('')
  const [tokenFieldError, setTokenFieldError] = useState<string | undefined>()
  const [inviteFormError, setInviteFormError] = useState<string | null>(null)
  const [acceptingInvitationId, setAcceptingInvitationId] = useState<string | null>(null)
  const [acceptingByToken, setAcceptingByToken] = useState(false)
  const [switchingOrgId, setSwitchingOrgId] = useState<string | null>(null)
  const [signingOut, setSigningOut] = useState(false)

  const orgInputId = useId()
  const tokenInputId = useId()

  const userEmail = me?.user.email ?? null
  const existingMemberships = me?.memberships ?? []

  const invitationsQuery = useQuery(myInvitationsQueryOptions(Boolean(me)))
  const pendingInvitations = (invitationsQuery.data?.items ?? []).filter(
    (invitation) => invitation.acceptedAt === null,
  )

  const isBusy = Boolean(
    creatingOrg || acceptingInvitationId || acceptingByToken || switchingOrgId || signingOut,
  )

  const signOutFromOrganization = async () => {
    setSigningOut(true)
    try {
      await signOut({ keepProfile: true })
      queryClient.clear()
      await navigate({ to: '/login', replace: true })
    } finally {
      profileStore.current.set(null)
      setSigningOut(false)
    }
  }

  const handleCreateOrganization = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const error = validateOrgNameInput(orgName)
    if (error) {
      setOrgNameError(error)
      setCreateFormError(null)
      return
    }

    setOrgNameError(undefined)
    setCreateFormError(null)
    setCreatingOrg(true)
    try {
      const created = await createOrganization({ name: orgName.trim() })
      await refreshActiveSessionProfile({
        queryClient,
        router,
        pathname: '/',
      })
      toast.success(`Organisasi ${created.organization.name} siap digunakan.`)
      await navigate({ to: '/', replace: true })
    } catch (err) {
      setCreateFormError(errorMessage(err, 'Gagal membuat organisasi.'))
    } finally {
      setCreatingOrg(false)
    }
  }

  const handleAcceptById = async (invitation: InvitationSummary) => {
    setInviteFormError(null)
    setAcceptingInvitationId(invitation.id)
    try {
      const accepted = await acceptInvitation({ invitationId: invitation.id })
      await refreshActiveSessionProfile({
        queryClient,
        router,
        pathname: '/',
      })
      toast.success(`Berhasil bergabung ke ${accepted.invitation.organizationName}.`)
      await navigate({ to: '/', replace: true })
    } catch (err) {
      setInviteFormError(errorMessage(err, 'Gagal menerima undangan.'))
    } finally {
      setAcceptingInvitationId(null)
    }
  }

  const handleAcceptByToken = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const extracted = extractInviteToken(tokenInput)
    if (!extracted) {
      setTokenFieldError('Masukkan kode atau tautan undangan')
      setInviteFormError(null)
      return
    }

    setTokenFieldError(undefined)
    setInviteFormError(null)
    setAcceptingByToken(true)
    try {
      const accepted = await acceptInvitation({ token: extracted })
      await refreshActiveSessionProfile({
        queryClient,
        router,
        pathname: '/',
      })
      toast.success(`Berhasil bergabung ke ${accepted.invitation.organizationName}.`)
      await navigate({ to: '/', replace: true })
    } catch (err) {
      setInviteFormError(errorMessage(err, 'Gagal memproses kode undangan.'))
    } finally {
      setAcceptingByToken(false)
    }
  }

  const handleSwitchExistingOrg = async (organizationId: string) => {
    setSwitchingOrgId(organizationId)
    try {
      await switchActiveOrganization(organizationId)
      await refreshActiveSessionProfile({
        queryClient,
        router,
        pathname: '/',
      })
      toast.success('Organisasi aktif berhasil dipilih.')
      await navigate({ to: '/', replace: true })
    } catch (err) {
      toast.error(errorMessage(err, 'Gagal mengaktifkan organisasi.'))
    } finally {
      setSwitchingOrgId(null)
    }
  }

  return (
    <div className={standalone ? 'space-y-6' : 'mx-auto max-w-4xl space-y-6 py-4 sm:py-8'}>
      <OrganizationOnboardingHeader
        standalone={standalone}
        userEmail={userEmail}
        signingOut={signingOut}
        isBusy={isBusy}
        onSignOut={() => void signOutFromOrganization()}
      />

      <ExistingMembershipsCard
        memberships={existingMemberships}
        switchingOrgId={switchingOrgId}
        isBusy={isBusy}
        onSwitch={(organizationId) => void handleSwitchExistingOrg(organizationId)}
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <CreateOrganizationCard
          orgInputId={orgInputId}
          orgName={orgName}
          orgNameError={orgNameError}
          createFormError={createFormError}
          creatingOrg={creatingOrg}
          isBusy={isBusy}
          onSubmit={(event) => void handleCreateOrganization(event)}
          onOrgNameBlur={() => {
            if (orgName.trim().length > 0 || orgNameError) {
              setOrgNameError(validateOrgNameInput(orgName))
            }
          }}
          onOrgNameChange={(next) => {
            setOrgName(next)
            if (orgNameError) {
              setOrgNameError(validateOrgNameInput(next))
            }
          }}
        />

        <Card className="flex flex-col p-6 sm:p-7">
          <div className="mb-4 flex size-11 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
            <MailCheckIcon aria-hidden="true" className="size-5" />
          </div>
          <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-foreground">
            Gabung ke organisasi
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            Terima undangan yang masuk atau tempel kode undangan dari pemilik organisasi.
          </p>

          <div className="mt-5 flex flex-1 flex-col gap-4">
            <FormErrorAlert message={inviteFormError} />
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-medium text-foreground">Undangan tertunda</p>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="min-h-11 text-muted-foreground sm:min-h-8"
                  disabled={invitationsQuery.isFetching || isBusy}
                  onClick={() => void invitationsQuery.refetch()}
                >
                  <RefreshCwIcon
                    className={cn('size-4', invitationsQuery.isFetching && 'animate-spin')}
                    aria-hidden="true"
                  />
                  Periksa lagi
                </Button>
              </div>
              <PendingInvitationsList
                isPending={invitationsQuery.isPending}
                isError={invitationsQuery.isError}
                error={invitationsQuery.error}
                userEmail={userEmail}
                invitations={pendingInvitations}
                acceptingInvitationId={acceptingInvitationId}
                isBusy={isBusy}
                onRetry={() => void invitationsQuery.refetch()}
                onAccept={(invitation) => void handleAcceptById(invitation)}
              />
            </div>

            <Separator />

            <form
              noValidate
              className="flex flex-1 flex-col gap-4"
              onSubmit={(event) => void handleAcceptByToken(event)}
            >
              <FormField
                label="Kode atau tautan undangan"
                htmlFor={tokenInputId}
                error={tokenFieldError}
              >
                <Input
                  id={tokenInputId}
                  name="inviteToken"
                  value={tokenInput}
                  placeholder="Tempel kode atau tautan /invite/..."
                  maxLength={256}
                  disabled={isBusy}
                  onChange={(event) => {
                    const next = event.target.value
                    setTokenInput(next)
                    if (tokenFieldError && next.trim().length > 0) {
                      setTokenFieldError(undefined)
                    }
                  }}
                />
              </FormField>
              <div className="mt-auto pt-1">
                <Button
                  type="submit"
                  variant="outline"
                  loading={acceptingByToken}
                  disabled={isBusy && !acceptingByToken}
                  className="w-full sm:w-auto"
                >
                  {acceptingByToken ? 'Memproses...' : 'Gabung dengan kode'}
                </Button>
              </div>
            </form>
          </div>
        </Card>
      </div>
    </div>
  )
}

export function Forbidden() {
  return (
    <div className="mx-auto max-w-lg py-10 sm:py-14">
      <Card className="p-6 sm:p-8">
        <div className="mb-4 flex size-12 items-center justify-center rounded-full bg-destructive-soft text-destructive">
          <ShieldAlertIcon aria-hidden="true" className="size-6" />
        </div>
        <h1 className="font-display text-2xl font-bold tracking-[-0.02em] text-foreground">
          Anda tidak punya akses
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Halaman ini tidak tersedia untuk peran Anda.
        </p>
        <div className="mt-6">
          <Button render={<Link to="/" />} className="px-6">
            Kembali ke ringkasan
          </Button>
        </div>
      </Card>
    </div>
  )
}

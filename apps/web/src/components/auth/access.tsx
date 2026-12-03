import type { RoleDTO } from '@babehwash-laundry-beta/shared/auth'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { Building2Icon, ShieldAlertIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { can, type AppAction } from '@/lib/access'
import { signOut } from '@/lib/auth-client'
import { profileStore } from '@/stores/profile'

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

export function NoOrganizationAccess() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const signOutFromOrganization = () => {
    void (async () => {
      try {
        await signOut({ keepProfile: true })
        queryClient.clear()
        await navigate({ to: '/login', replace: true })
      } finally {
        profileStore.current.set(null)
      }
    })()
  }

  return (
    <div className="mx-auto max-w-lg py-10 sm:py-14">
      <Card className="p-6 sm:p-8">
        <div className="mb-4 flex size-12 items-center justify-center rounded-full bg-warning-soft text-warning">
          <Building2Icon aria-hidden="true" className="size-6" />
        </div>
        <h1 className="font-display text-2xl font-bold tracking-[-0.02em] text-foreground">
          Anda tidak punya akses organisasi
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Akun ini belum terhubung ke organisasi aktif.
        </p>
        <div className="mt-6">
          <Button type="button" className="px-6" onClick={signOutFromOrganization}>
            Keluar
          </Button>
        </div>
      </Card>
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
          <Button asChild className="px-6">
            <Link to="/">Kembali ke dasbor</Link>
          </Button>
        </div>
      </Card>
    </div>
  )
}

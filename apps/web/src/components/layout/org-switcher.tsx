import type { MeResponseDTO } from '@babehwash-laundry-beta/shared/auth'
import { CreateOrganizationInputSchema } from '@babehwash-laundry-beta/shared/contracts'
import { useQueryClient } from '@tanstack/react-query'
import { useNavigate, useRouter, useRouterState } from '@tanstack/react-router'
import { Building2Icon, ChevronsUpDownIcon, LoaderCircleIcon, PlusIcon } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import { AppLogoMark } from '@/components/layout/app-logo'
import { Badge } from '@/components/ui/badge'
import { FormDrawer, FormDrawerFooter } from '@/components/ui/drawer'
import { FormErrorAlert, FormField } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from '@/components/ui/popover'
import { Separator } from '@/components/ui/separator'
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar'
import { activeMembership, roleLabel } from '@/lib/access'
import {
  createOrganization,
  refreshActiveSessionProfile,
  switchActiveOrganization,
} from '@/lib/organizations'
import { cn } from '@/lib/utils'
import { toast } from '@/stores/toast'

function validateOrganizationName(value: string): string | undefined {
  const parsed = CreateOrganizationInputSchema.safeParse({ name: value })
  if (parsed.success) return undefined
  return parsed.error.issues[0]?.message ?? 'Masukkan nama organisasi'
}

/** Sidebar organization switcher and dialog to create a new organization. */
export function OrgSwitcher({ me }: { me: MeResponseDTO }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)
  const [orgName, setOrgName] = useState('')
  const [fieldError, setFieldError] = useState<string | undefined>()
  const [formError, setFormError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [switchingOrgId, setSwitchingOrgId] = useState<string | null>(null)

  const createFormId = useId()
  const orgNameInputId = useId()
  const queryClient = useQueryClient()
  const router = useRouter()
  const navigate = useNavigate()
  const activePathname = useRouterState({ select: (state) => state.location.pathname })
  const { state, isMobile, setOpenMobile } = useSidebar()

  const currentOrg = activeMembership(me)
  const organizationName = currentOrg?.organizationName ?? 'Tanpa organisasi'

  const resetCreateForm = () => {
    setOrgName('')
    setFieldError(undefined)
    setFormError(null)
  }

  const handleCreateDialogChange = (nextOpen: boolean) => {
    if (creating) return
    setCreateOpen(nextOpen)
    if (!nextOpen) {
      resetCreateForm()
    }
  }

  const openCreateDialog = () => {
    setMenuOpen(false)
    resetCreateForm()
    setCreateOpen(true)
  }

  const handleSwitchOrganization = async (organizationId: string) => {
    if (switchingOrgId) return
    if (organizationId === me.activeOrganizationId) {
      setMenuOpen(false)
      return
    }

    setSwitchingOrgId(organizationId)
    try {
      await switchActiveOrganization(organizationId)
      const freshMe = await refreshActiveSessionProfile({
        queryClient,
        router,
        pathname: '/',
      })
      setMenuOpen(false)
      if (isMobile) setOpenMobile(false)
      const switchedOrg = freshMe.memberships.find(
        (membership) => membership.organizationId === organizationId,
      )
      toast.success(
        switchedOrg
          ? `Beralih ke ${switchedOrg.organizationName}.`
          : 'Organisasi aktif diperbarui.',
      )
      if (activePathname !== '/') {
        await navigate({ to: '/', replace: true })
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Gagal berpindah organisasi.')
    } finally {
      setSwitchingOrgId(null)
    }
  }

  const handleCreateSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const validationError = validateOrganizationName(orgName)
    if (validationError) {
      setFieldError(validationError)
      setFormError(null)
      return
    }

    setFieldError(undefined)
    setFormError(null)
    setCreating(true)
    try {
      const created = await createOrganization({ name: orgName.trim() })
      await refreshActiveSessionProfile({
        queryClient,
        router,
        pathname: '/',
      })
      setCreateOpen(false)
      resetCreateForm()
      if (isMobile) setOpenMobile(false)
      toast.success(`Organisasi ${created.organization.name} dibuat.`)
      if (activePathname !== '/') {
        await navigate({ to: '/', replace: true })
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Gagal membuat organisasi.'
      setFormError(message)
      toast.error(message)
    } finally {
      setCreating(false)
    }
  }

  return (
    <>
      <SidebarMenu>
        <SidebarMenuItem>
          <Popover open={menuOpen} onOpenChange={setMenuOpen}>
            <PopoverTrigger
              render={
                <SidebarMenuButton
                  size="lg"
                  aria-label="Pilih atau buat organisasi"
                  className="w-full cursor-pointer data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
                />
              }
            >
              <AppLogoMark size="md" />
              <div className="grid min-w-0 flex-1 text-left leading-tight group-data-[collapsible=icon]:hidden">
                <span className="truncate font-display text-sm font-bold tracking-tight text-sidebar-foreground">
                  Babehwash Laundry
                </span>
                <span className="truncate text-sm text-muted-foreground">{organizationName}</span>
              </div>
              <ChevronsUpDownIcon
                className="ml-auto size-4 shrink-0 group-data-[collapsible=icon]:hidden"
                aria-hidden="true"
              />
            </PopoverTrigger>
            <PopoverContent
              align="start"
              side={isMobile ? 'bottom' : state === 'collapsed' ? 'right' : 'bottom'}
              className="w-72 p-2"
            >
              <PopoverHeader className="px-2 py-1.5">
                <PopoverTitle className="text-sm font-semibold">Organisasi</PopoverTitle>
                <PopoverDescription className="truncate text-sm">
                  {me.user.email}
                </PopoverDescription>
              </PopoverHeader>
              <Separator className="my-1.5" />
              <div className="flex max-h-64 flex-col gap-1 overflow-y-auto">
                {me.memberships.length === 0 ? (
                  <p className="px-2.5 py-2 text-sm text-muted-foreground">
                    Belum ada organisasi aktif.
                  </p>
                ) : (
                  me.memberships.map((membership) => {
                    const isActive = membership.organizationId === me.activeOrganizationId
                    const isSwitching = switchingOrgId === membership.organizationId
                    return (
                      <button
                        key={membership.organizationId}
                        type="button"
                        disabled={Boolean(switchingOrgId)}
                        aria-current={isActive ? 'true' : undefined}
                        onClick={() => void handleSwitchOrganization(membership.organizationId)}
                        className={cn(
                          'flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-60',
                          isActive
                            ? 'bg-accent font-semibold text-accent-foreground'
                            : 'text-foreground hover:bg-accent/70',
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          {isSwitching ? (
                            <LoaderCircleIcon
                              className="size-4 shrink-0 animate-spin text-muted-foreground"
                              aria-hidden="true"
                            />
                          ) : (
                            <Building2Icon
                              className="size-4 shrink-0 text-muted-foreground"
                              aria-hidden="true"
                            />
                          )}
                          <span className="truncate">{membership.organizationName}</span>
                        </span>
                        <Badge
                          variant={membership.role === 'owner' ? 'capital' : 'muted'}
                          className="shrink-0"
                        >
                          {roleLabel(membership.role)}
                        </Badge>
                      </button>
                    )
                  })
                )}
              </div>
              <Separator className="my-1.5" />
              <button
                type="button"
                disabled={Boolean(switchingOrgId)}
                onClick={openCreateDialog}
                className="flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-xl px-2.5 py-2 text-left text-sm font-medium text-foreground transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-60"
              >
                <PlusIcon className="size-4 shrink-0" aria-hidden="true" />
                <span>Buat organisasi</span>
              </button>
            </PopoverContent>
          </Popover>
        </SidebarMenuItem>
      </SidebarMenu>

      <FormDrawer
        open={createOpen}
        onOpenChange={handleCreateDialogChange}
        title="Buat organisasi baru"
        description="Anda akan menjadi pemilik organisasi ini dan langsung aktif menggunakannya."
        footer={
          <FormDrawerFooter
            formId={createFormId}
            submitLabel={creating ? 'Menyimpan...' : 'Buat organisasi'}
            loading={creating}
            onCancel={() => handleCreateDialogChange(false)}
          />
        }
      >
        <form
          id={createFormId}
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(event) => void handleCreateSubmit(event)}
        >
          <FormErrorAlert message={formError} />
          <FormField label="Nama organisasi" htmlFor={orgNameInputId} required error={fieldError}>
            <Input
              id={orgNameInputId}
              name="organizationName"
              value={orgName}
              placeholder="Mis. Babehwash Laundry Pusat"
              maxLength={120}
              required
              disabled={creating}
              onBlur={() => {
                if (orgName.trim().length > 0 || fieldError) {
                  setFieldError(validateOrganizationName(orgName))
                }
              }}
              onChange={(event) => {
                const nextValue = event.target.value
                setOrgName(nextValue)
                if (fieldError) {
                  setFieldError(validateOrganizationName(nextValue))
                }
              }}
            />
          </FormField>
        </form>
      </FormDrawer>
    </>
  )
}

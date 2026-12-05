import {
  AcceptInvitationInputSchema,
  AcceptInvitationResponseSchema,
  CreateInvitationInputSchema,
  CreateInvitationResponseSchema,
  CreateOrganizationInputSchema,
  CreateOrganizationResponseSchema,
  InvitationListResponseSchema,
  type AcceptInvitationInput,
  type AcceptInvitationResponse,
  type CreateInvitationInput,
  type CreateInvitationResponse,
  type CreateOrganizationInput,
  type CreateOrganizationResponse,
  type InvitationListResponse,
} from '@babehwash-laundry-beta/shared/contracts'
import { queryOptions, type QueryClient } from '@tanstack/react-query'
import { z } from 'zod/v4-mini'
import { activeRole, routeAccess } from '@/lib/access'
import { fetchMe, meQueryOptions } from '@/lib/me'
import { writeClientSession } from '@/lib/session'
import { ApiClientRequestError, apiCall, getClientApiBaseUrl } from '@/services/http'
import { profileStore } from '@/stores/profile'
import { sessionStore } from '@/stores/session'

const OrganizationIdSchema = z.uuid('ID organisasi tidak valid.')

export const SwitchActiveOrganizationResponseSchema = z.object({
  activeOrganizationId: z.uuid(),
})

export type SwitchActiveOrganizationResponse = z.infer<
  typeof SwitchActiveOrganizationResponseSchema
>

export const myInvitationsQueryKey = ['me', 'invitations'] as const

function toValidationError(
  error: z.core.$ZodError,
  fallbackMessage: string,
): ApiClientRequestError {
  return new ApiClientRequestError({
    status: 400,
    code: 'validation_error',
    message: error.issues[0]?.message ?? fallbackMessage,
  })
}

/** Extracts an invitation token from a raw token string or `/invite/<token>` URL. */
export function extractInviteToken(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''

  const match = /\/invite\/([^/?#]+)/i.exec(trimmed)
  if (match?.[1]) {
    try {
      return decodeURIComponent(match[1]).trim()
    } catch {
      return match[1].trim()
    }
  }

  return trimmed
}

/** Creates a new organization and makes the current user its owner (`POST /api/organizations`). */
export async function createOrganization(
  input: CreateOrganizationInput,
): Promise<CreateOrganizationResponse> {
  const parsed = CreateOrganizationInputSchema.safeParse(input)
  if (!parsed.success) {
    throw toValidationError(parsed.error, 'Nama organisasi tidak valid.')
  }

  return await apiCall({
    url: `${getClientApiBaseUrl()}/organizations`,
    schema: CreateOrganizationResponseSchema,
    init: {
      method: 'POST',
      body: JSON.stringify(parsed.data),
    },
  })
}

/** Fetches pending organization invitations addressed to the signed-in user (`GET /api/me/invitations`). */
export async function listMyInvitations(): Promise<InvitationListResponse> {
  return await apiCall({
    url: `${getClientApiBaseUrl()}/me/invitations`,
    schema: InvitationListResponseSchema,
    init: { method: 'GET' },
  })
}

/** TanStack Query options for pending invitations of the signed-in user. */
export function myInvitationsQueryOptions(enabled = true) {
  return queryOptions({
    queryKey: myInvitationsQueryKey,
    enabled,
    queryFn: () => listMyInvitations(),
  })
}

/** Creates a member invitation inside an organization (`POST /api/organizations/:orgId/invitations`). */
export async function createInvitation(
  organizationId: string,
  input: CreateInvitationInput,
): Promise<CreateInvitationResponse> {
  const parsedOrgId = OrganizationIdSchema.safeParse(organizationId)
  if (!parsedOrgId.success) {
    throw toValidationError(parsedOrgId.error, 'ID organisasi tidak valid.')
  }

  const parsedInput = CreateInvitationInputSchema.safeParse(input)
  if (!parsedInput.success) {
    throw toValidationError(parsedInput.error, 'Data undangan tidak valid.')
  }

  return await apiCall({
    url: `${getClientApiBaseUrl()}/organizations/${encodeURIComponent(parsedOrgId.data)}/invitations`,
    schema: CreateInvitationResponseSchema,
    init: {
      method: 'POST',
      body: JSON.stringify(parsedInput.data),
    },
  })
}

/** Accepts an organization invitation by token or invitationId (`POST /api/invitations/accept`). */
export async function acceptInvitation(
  input: AcceptInvitationInput,
): Promise<AcceptInvitationResponse> {
  const parsed = AcceptInvitationInputSchema.safeParse(input)
  if (!parsed.success) {
    throw toValidationError(parsed.error, 'Kode undangan tidak valid.')
  }

  return await apiCall({
    url: `${getClientApiBaseUrl()}/invitations/accept`,
    schema: AcceptInvitationResponseSchema,
    init: {
      method: 'POST',
      body: JSON.stringify(parsed.data),
    },
  })
}

/** Switches the active organization for the signed-in user (`POST /api/organizations/:orgId/switch`). */
export async function switchActiveOrganization(
  organizationId: string,
): Promise<SwitchActiveOrganizationResponse> {
  const parsedOrgId = OrganizationIdSchema.safeParse(organizationId)
  if (!parsedOrgId.success) {
    throw toValidationError(parsedOrgId.error, 'ID organisasi tidak valid.')
  }

  return await apiCall({
    url: `${getClientApiBaseUrl()}/organizations/${encodeURIComponent(parsedOrgId.data)}/switch`,
    schema: SwitchActiveOrganizationResponseSchema,
    init: { method: 'POST' },
  })
}

/** Reloads `/me`, updates cached profile/session state, and invalidates tenant-scoped queries. */
export async function refreshActiveSessionProfile({
  queryClient,
  router,
  pathname = '/',
}: {
  queryClient: QueryClient
  router: { invalidate: () => Promise<void> }
  pathname?: string
}) {
  const freshMe = await fetchMe()
  const currentSession = sessionStore.current.peek()
  if (currentSession) {
    writeClientSession({
      ...currentSession,
      organizationId: freshMe.activeOrganizationId,
    })
  }

  queryClient.setQueryData(meQueryOptions().queryKey, freshMe)

  const nextRole = activeRole(freshMe)
  profileStore.current.set({
    me: freshMe,
    role: nextRole,
    access: routeAccess(nextRole, pathname),
  })

  await queryClient.invalidateQueries({
    predicate: (query) => query.queryKey[0] !== 'me',
  })
  await router.invalidate()

  return freshMe
}

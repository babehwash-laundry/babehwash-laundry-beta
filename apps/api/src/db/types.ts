import {
  avatarPresetPath,
  AvatarPresetDTOSchema,
  type AvatarPresetIdDTO,
} from '@babehwash-laundry-beta/shared/auth'
import type {
  AcceptInvitationResponse,
  AuditLogDTO,
  AuditLogListParamsDTO,
  CreateInvitationResponse,
  CreateOrganizationResponse,
  InvitationSummary,
  RunWorkspaceSeedStepResponse,
  WorkspaceSeedStepId,
  WorkspaceSetupStatus,
} from '@babehwash-laundry-beta/shared/contracts'
import type { CustomersRepository } from '../repositories/customers/types'
import type { DeliveriesRepository } from '../repositories/deliveries/types'
import type {
  AcceptInvitationParams,
  CreateInvitationParams,
} from '../repositories/invitations/types'
import type { CreateMemberInput } from '../repositories/members/createMember'
import type { OrganizationMemberDTO } from '../repositories/members/findMemberList'
import type { MembershipOutletBinding } from '../repositories/members/findMembershipOutletBindings'
import type { UpdateMemberInput } from '../repositories/members/updateMember'
import type {
  CreateNotificationLogInput,
  NotificationLogDTO,
  OrderReceiptContext,
} from '../repositories/notifications/types'
import type { OrdersRepository } from '../repositories/orders/types'
import type {
  CreateOrganizationParams,
  SetActiveOrganizationParams,
  SetActiveOrganizationResult,
} from '../repositories/organizations/types'
import type { ProductionRepository } from '../repositories/production/types'

export type Page<T> = {
  items: T[]
  limit: number
  offset: number
  total: number
}

export type DeleteResult = 'deleted' | 'missing' | 'conflict'

export type DeleteMemberResult =
  | { status: 'missing' }
  | {
      status: 'deleted'
      userId: string
      avatarObjectKey: string | null
      canDeleteAuthAccount: boolean
    }

export type UserAvatarRecord = {
  userId: string
  email: string
  fullName: string | null
  avatarPreset: AvatarPresetIdDTO
  avatarObjectKey: string | null
}

export type UpdateUserProfileInput = {
  fullName?: string
  email?: string
  avatarPreset?: AvatarPresetIdDTO
  clearCustomAvatar?: boolean
}

export type AuditActor = {
  userId: string | null
  email?: string | null | undefined
  fullName?: string | null | undefined
}

export type UserAvatarUpdateResult = {
  user: UserAvatarRecord
  previousAvatarObjectKey: string | null
}

const REDACTED_AUDIT_KEYS = new Set([
  'password',
  'encryptedPassword',
  'encrypted_password',
  'passwordHash',
  'password_hash',
  'token',
  'accessToken',
  'refreshToken',
  'secret',
])

function sanitizeAuditValue(value: unknown): unknown {
  if (value === undefined || value === null) return null
  if (typeof value === 'bigint') return value.toString()
  if (value instanceof Date) return value.toISOString()
  if (Array.isArray(value)) return value.map((entry) => sanitizeAuditValue(entry))
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [key, entry] of Object.entries(value)) {
      if (REDACTED_AUDIT_KEYS.has(key) || entry === undefined) continue
      out[key] = sanitizeAuditValue(entry)
    }
    return out
  }
  return value
}

export function sanitizeAuditRecord(
  record: Record<string, unknown> | null | undefined,
): Record<string, unknown> | null {
  if (!record) return null
  return sanitizeAuditValue(record) as Record<string, unknown>
}

export function jakartaDayStart(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00.000+07:00`)
}

export function jakartaNextDayStart(isoDate: string): Date {
  return new Date(jakartaDayStart(isoDate).getTime() + 86_400_000)
}

export function memberSnapshot(member: {
  id: string
  organizationId: string
  userId: string
  email: string
  fullName: string | null
  role: string
  outletId?: string | null
}): Record<string, unknown> {
  return {
    id: member.id,
    organizationId: member.organizationId,
    userId: member.userId,
    email: member.email,
    fullName: member.fullName,
    role: member.role,
    outletId: member.outletId ?? null,
  }
}

export type NotificationsRepository = {
  createNotificationLog(input: CreateNotificationLogInput): Promise<NotificationLogDTO>
  listNotificationLogsByOrder(
    organizationId: string,
    orderId: string,
  ): Promise<NotificationLogDTO[]>
  findOrderReceiptContext(organizationId: string, orderId: string): Promise<OrderReceiptContext>
}

export type {
  AcceptInvitationParams,
  CreateInvitationParams,
  CreateMemberInput,
  CreateOrganizationParams,
  MembershipOutletBinding,
  OrganizationMemberDTO,
  SetActiveOrganizationParams,
  SetActiveOrganizationResult,
  UpdateMemberInput,
}

export function userProfileSnapshot(user: UserAvatarRecord): Record<string, unknown> {
  return {
    userId: user.userId,
    email: user.email,
    fullName: user.fullName,
    avatarPreset: user.avatarPreset,
    avatarObjectKey: user.avatarObjectKey,
  }
}

export function normalizeAvatarPreset(raw: string | null | undefined): AvatarPresetIdDTO {
  const parsed = AvatarPresetDTOSchema.safeParse(raw)
  return parsed.success ? parsed.data : 'preset-01'
}

export function buildAvatarFields(input: {
  avatarPreset: string | null | undefined
  avatarObjectKey: string | null | undefined
  organizationId?: string
  userId?: string
}): {
  avatarPreset: AvatarPresetIdDTO
  hasCustomAvatar: boolean
  avatarUrl: string
} {
  const avatarPreset = normalizeAvatarPreset(input.avatarPreset)
  const key =
    input.avatarObjectKey && input.avatarObjectKey.trim().length > 0 ? input.avatarObjectKey : null
  const hasCustomAvatar = Boolean(key)
  const avatarUrl = key
    ? input.organizationId && input.userId
      ? `/organizations/${input.organizationId}/members/${input.userId}/avatar?v=${encodeURIComponent(key)}`
      : `/me/avatar?v=${encodeURIComponent(key)}`
    : avatarPresetPath(avatarPreset)

  return {
    avatarPreset,
    hasCustomAvatar,
    avatarUrl,
  }
}

export type AppRepository = {
  getUserAvatar(userId: string): Promise<UserAvatarRecord | null>
  getOrganizationMemberAvatar(
    organizationId: string,
    userId: string,
  ): Promise<UserAvatarRecord | null>
  updateUserProfile(
    userId: string,
    input: UpdateUserProfileInput,
    actor?: AuditActor,
  ): Promise<UserAvatarUpdateResult | null>
  setUserAvatarObjectKey(
    userId: string,
    objectKey: string | null,
    actor?: AuditActor,
  ): Promise<UserAvatarUpdateResult | null>

  listMembers(organizationId: string): Promise<OrganizationMemberDTO[]>
  createMember(
    organizationId: string,
    input: CreateMemberInput,
    actor?: AuditActor,
  ): Promise<OrganizationMemberDTO>
  updateMember(
    organizationId: string,
    memberId: string,
    input: UpdateMemberInput,
    actor?: AuditActor,
  ): Promise<OrganizationMemberDTO | null>
  deleteMember(
    organizationId: string,
    memberId: string,
    actor?: AuditActor,
  ): Promise<DeleteMemberResult>
  listMembershipOutletBindings(userId: string): Promise<MembershipOutletBinding[]>

  createOrganization(params: CreateOrganizationParams): Promise<CreateOrganizationResponse>
  setActiveOrganization(params: SetActiveOrganizationParams): Promise<SetActiveOrganizationResult>
  getOrganizationSetupPending(organizationId: string): Promise<boolean>
  getOrganizationSetupStatus(organizationId: string): Promise<WorkspaceSetupStatus>
  runOrganizationSetupStep(params: {
    organizationId: string
    stepId: WorkspaceSeedStepId
    actor?: AuditActor | undefined
  }): Promise<RunWorkspaceSeedStepResponse>
  createInvitation(params: CreateInvitationParams): Promise<CreateInvitationResponse>
  listPendingInvitationsByEmail(email: string): Promise<InvitationSummary[]>
  acceptInvitation(params: AcceptInvitationParams): Promise<AcceptInvitationResponse>

  listAuditLogs(organizationId: string, query: AuditLogListParamsDTO): Promise<Page<AuditLogDTO>>

  /** Wave 2 domain repositories composed for injection/tests and Worker consistency. */
  customers: CustomersRepository
  orders: OrdersRepository
  production: ProductionRepository
  deliveries: DeliveriesRepository
  notifications: NotificationsRepository
}

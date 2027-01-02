import { randomUUID } from 'node:crypto'
import type { MeResponseDTO } from '@babehwash-laundry-beta/shared/auth'
import {
  createInitialOrganizationSetupState,
  hasPendingOrganizationSetup,
  toWorkspaceSetupStatus,
  type AuditActionDTO,
  type AuditEntityTypeDTO,
  type AuditLogDTO,
  type MemberDTO,
  type OrganizationSetupState,
} from '@babehwash-laundry-beta/shared/contracts'
import { RepositoryError } from '../http/errors'
import { createMemoryCustomersRepository } from '../repositories/customers/createMemoryCustomersRepository'
import { createMemoryDeliveriesRepository } from '../repositories/deliveries/memory'
import { toInvitationSummary } from '../repositories/invitations/mapInvitation'
import { generateInvitationToken, hashInvitationToken } from '../repositories/invitations/token'
import { InvitationError } from '../repositories/invitations/types'
import type { CreateMemberInput } from '../repositories/members/createMember'
import type { OrganizationMemberDTO } from '../repositories/members/findMemberList'
import type { MembershipOutletBinding } from '../repositories/members/findMembershipOutletBindings'
import type { UpdateMemberInput } from '../repositories/members/updateMember'
import type {
  CreateNotificationLogInput,
  NotificationLogDTO,
  OrderReceiptContext,
} from '../repositories/notifications/types'
import {
  buildDefaultDiscountVouchers,
  type DefaultDiscountVoucherInsert,
} from '../repositories/master/defaultVouchers'
import { createMemoryOrdersRepository } from '../repositories/orders/createMemoryOrdersRepository'
import { OrganizationError } from '../repositories/organizations/types'
import { createMemoryProductionRepository } from '../repositories/production/memory'
import {
  buildAvatarFields,
  jakartaDayStart,
  jakartaNextDayStart,
  memberSnapshot,
  normalizeAvatarPreset,
  sanitizeAuditRecord,
  type AppRepository,
  type AuditActor,
  type DeleteMemberResult,
  type NotificationsRepository,
  type UserAvatarRecord,
} from './types'

export type MemoryMemberSeed = {
  id?: string
  organizationId: string
  userId: string
  email: string
  fullName: string | null
  role: MemberDTO['role']
  outletId?: string | null
  avatarPreset?: MemberDTO['avatarPreset']
  avatarObjectKey?: string | null
}

export type MemoryUserSeed = {
  userId: string
  email: string
  fullName: string | null
  avatarPreset?: MemberDTO['avatarPreset']
  avatarObjectKey?: string | null
  activeOrganizationId?: string | null
}

export type MemoryOrganizationSeed = {
  id: string
  name: string
  currency?: string
  currencyScale?: number
  setupState?: OrganizationSetupState | null
  createdAt?: Date
}

export type MemoryInvitationSeed = {
  id?: string
  organizationId: string
  email: string
  tokenHash: string
  role: MemberDTO['role']
  invitedBy?: string | null
  invitedByName?: string | null
  expiresAt: Date
  acceptedAt?: Date | null
  createdAt?: Date
}

export type MemoryAppRepository = AppRepository & {
  getPrincipalSnapshot(userId: string): MeResponseDTO | null
  listStoredInvitations(): ReadonlyArray<{
    id: string
    organizationId: string
    email: string
    tokenHash: string
    role: MemberDTO['role']
    invitedBy: string | null
    expiresAt: Date
    acceptedAt: Date | null
    createdAt: Date
  }>
  listStoredVouchers(organizationId?: string): ReadonlyArray<
    DefaultDiscountVoucherInsert & {
      id: string
      createdAt: string
      updatedAt: string
    }
  >
}

function createMemoryNotificationsRepository(): NotificationsRepository {
  const logs: NotificationLogDTO[] = []
  const receipts = new Map<string, OrderReceiptContext>()

  return {
    async createNotificationLog(input: CreateNotificationLogInput) {
      const row: NotificationLogDTO = {
        id: randomUUID(),
        organizationId: input.organizationId,
        orderId: input.orderId ?? null,
        channel: input.channel ?? 'whatsapp',
        destination: input.destination,
        payload: input.payload ?? null,
        status: input.status,
        providerResponse: input.providerResponse ?? null,
        createdBy: input.createdBy ?? null,
        createdAt: new Date().toISOString(),
      }
      logs.unshift(row)
      return row
    },
    async listNotificationLogsByOrder(organizationId, orderId) {
      return logs.filter(
        (entry) => entry.organizationId === organizationId && entry.orderId === orderId,
      )
    },
    async findOrderReceiptContext(organizationId, orderId) {
      const key = `${organizationId}:${orderId}`
      const receipt = receipts.get(key)
      if (!receipt) {
        throw new RepositoryError('not_found', 'Order tidak ditemukan')
      }
      return receipt
    },
  }
}

type MemoryOrganizationRecord = {
  id: string
  name: string
  currency: string
  currencyScale: number
  setupState: OrganizationSetupState | null
  createdAt: Date
}

type MemoryInvitationRecord = {
  id: string
  organizationId: string
  email: string
  tokenHash: string
  role: MemberDTO['role']
  invitedBy: string | null
  invitedByName: string | null
  expiresAt: Date
  acceptedAt: Date | null
  createdAt: Date
}

type MemoryMemberRecord = OrganizationMemberDTO & { avatarObjectKey: string | null }

function seedOrganizations(
  organizations: Map<string, MemoryOrganizationRecord>,
  items: MemoryOrganizationSeed[],
) {
  for (const org of items) {
    organizations.set(org.id, {
      id: org.id,
      name: org.name,
      currency: org.currency ?? 'IDR',
      currencyScale: org.currencyScale ?? 0,
      setupState: org.setupState ?? null,
      createdAt: org.createdAt ?? new Date(),
    })
  }
}

function seedUsers(
  users: Map<string, UserAvatarRecord>,
  activeOrganizationIds: Map<string, string | null>,
  items: MemoryUserSeed[],
) {
  for (const user of items) {
    const avatarPreset = normalizeAvatarPreset(user.avatarPreset)
    const avatarObjectKey = user.avatarObjectKey ?? null
    users.set(user.userId, {
      userId: user.userId,
      email: user.email.trim().toLowerCase(),
      fullName: user.fullName,
      avatarPreset,
      avatarObjectKey,
    })
    activeOrganizationIds.set(user.userId, user.activeOrganizationId ?? null)
  }
}

function seedMembers(
  store: {
    organizations: Map<string, MemoryOrganizationRecord>
    users: Map<string, UserAvatarRecord>
    activeOrganizationIds: Map<string, string | null>
    members: Map<string, MemoryMemberRecord>
  },
  items: MemoryMemberSeed[],
) {
  for (const item of items) {
    const id = item.id ?? randomUUID()
    const avatarPreset = normalizeAvatarPreset(item.avatarPreset)
    const avatarObjectKey = item.avatarObjectKey ?? null
    if (!store.organizations.has(item.organizationId)) {
      store.organizations.set(item.organizationId, {
        id: item.organizationId,
        name: `Organisasi ${item.organizationId.slice(0, 8)}`,
        currency: 'IDR',
        currencyScale: 0,
        setupState: null,
        createdAt: new Date(),
      })
    }
    if (!store.users.has(item.userId)) {
      store.users.set(item.userId, {
        userId: item.userId,
        email: item.email.trim().toLowerCase(),
        fullName: item.fullName,
        avatarPreset,
        avatarObjectKey,
      })
    }
    if (!store.activeOrganizationIds.has(item.userId)) {
      store.activeOrganizationIds.set(item.userId, item.organizationId)
    }
    store.members.set(id, {
      id,
      organizationId: item.organizationId,
      userId: item.userId,
      email: item.email.trim().toLowerCase(),
      fullName: item.fullName,
      role: item.role,
      outletId: item.outletId ?? null,
      ...buildAvatarFields({
        avatarPreset,
        avatarObjectKey,
        organizationId: item.organizationId,
        userId: item.userId,
      }),
      avatarObjectKey,
    })
  }
}

function seedInvitations(
  invitations: Map<string, MemoryInvitationRecord>,
  items: MemoryInvitationSeed[],
) {
  for (const inv of items) {
    const id = inv.id ?? randomUUID()
    invitations.set(id, {
      id,
      organizationId: inv.organizationId,
      email: inv.email.trim().toLowerCase(),
      tokenHash: inv.tokenHash,
      role: inv.role,
      invitedBy: inv.invitedBy ?? null,
      invitedByName: inv.invitedByName ?? null,
      expiresAt: inv.expiresAt,
      acceptedAt: inv.acceptedAt ?? null,
      createdAt: inv.createdAt ?? new Date(),
    })
  }
}

export function createMemoryRepository(seed?: {
  members?: MemoryMemberSeed[]
  users?: MemoryUserSeed[]
  organizations?: MemoryOrganizationSeed[]
  invitations?: MemoryInvitationSeed[]
}): MemoryAppRepository {
  const users = new Map<string, UserAvatarRecord>()
  const activeOrganizationIds = new Map<string, string | null>()
  const organizations = new Map<string, MemoryOrganizationRecord>()
  const members = new Map<string, MemoryMemberRecord>()
  const invitations = new Map<string, MemoryInvitationRecord>()
  const storedVouchers: Array<
    DefaultDiscountVoucherInsert & {
      id: string
      createdAt: string
      updatedAt: string
    }
  > = []
  const auditLogs: AuditLogDTO[] = []

  if (seed?.organizations) seedOrganizations(organizations, seed.organizations)
  if (seed?.users) seedUsers(users, activeOrganizationIds, seed.users)
  if (seed?.members)
    seedMembers({ organizations, users, activeOrganizationIds, members }, seed.members)
  if (seed?.invitations) seedInvitations(invitations, seed.invitations)

  function recordAudit(input: {
    organizationId: string | null
    actor?: AuditActor
    action: AuditActionDTO
    entityType: AuditEntityTypeDTO
    entityId: string
    beforeData?: Record<string, unknown> | null
    afterData?: Record<string, unknown> | null
    metadata?: Record<string, unknown> | null
  }) {
    auditLogs.unshift({
      id: randomUUID(),
      organizationId: input.organizationId,
      actorUserId: input.actor?.userId ?? null,
      actorEmail: input.actor?.email ?? null,
      actorFullName: input.actor?.fullName ?? null,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      beforeData: sanitizeAuditRecord(input.beforeData),
      afterData: sanitizeAuditRecord(input.afterData),
      metadata: sanitizeAuditRecord(input.metadata),
      createdAt: new Date().toISOString(),
    })
  }

  return {
    async getUserAvatar(userId) {
      return users.get(userId) ?? null
    },

    async getOrganizationMemberAvatar(organizationId, userId) {
      const hasMembership = [...members.values()].some(
        (m) => m.organizationId === organizationId && m.userId === userId,
      )
      if (!hasMembership) return null
      return users.get(userId) ?? null
    },

    async updateUserProfile(userId, input, actor) {
      const existing = users.get(userId)
      if (!existing) return null
      const previousAvatarObjectKey = input.clearCustomAvatar ? existing.avatarObjectKey : null
      const updated: UserAvatarRecord = {
        ...existing,
        fullName: input.fullName !== undefined ? input.fullName : existing.fullName,
        email: input.email !== undefined ? input.email : existing.email,
        avatarPreset: input.avatarPreset !== undefined ? input.avatarPreset : existing.avatarPreset,
        avatarObjectKey: input.clearCustomAvatar ? null : existing.avatarObjectKey,
      }
      users.set(userId, updated)
      recordAudit({
        organizationId: null,
        actor,
        action: 'update',
        entityType: 'user_profile',
        entityId: userId,
        beforeData: existing,
        afterData: updated,
      })
      return { user: updated, previousAvatarObjectKey }
    },

    async setUserAvatarObjectKey(userId, objectKey, actor) {
      const existing = users.get(userId)
      if (!existing) return null
      const previousAvatarObjectKey = existing.avatarObjectKey
      const updated: UserAvatarRecord = { ...existing, avatarObjectKey: objectKey }
      users.set(userId, updated)
      recordAudit({
        organizationId: null,
        actor,
        action: 'update',
        entityType: 'user_profile',
        entityId: userId,
        beforeData: existing,
        afterData: updated,
      })
      return { user: updated, previousAvatarObjectKey }
    },

    async listMembers(organizationId) {
      return [...members.values()]
        .filter((m) => m.organizationId === organizationId)
        .map(({ avatarObjectKey: _ignored, ...rest }) => rest)
    },

    async createMember(organizationId, input: CreateMemberInput, actor) {
      const emailLower = input.email.toLowerCase()
      const duplicate = [...members.values()].find(
        (m) => m.organizationId === organizationId && m.email.toLowerCase() === emailLower,
      )
      if (duplicate) {
        throw new RepositoryError('conflict', 'Email sudah terdaftar pada organisasi ini')
      }
      const userId = randomUUID()
      const id = randomUUID()
      const record: UserAvatarRecord = {
        userId,
        email: emailLower,
        fullName: input.fullName,
        avatarPreset: 'preset-01',
        avatarObjectKey: null,
      }
      users.set(userId, record)
      const member: OrganizationMemberDTO & { avatarObjectKey: string | null } = {
        id,
        organizationId,
        userId,
        email: emailLower,
        fullName: input.fullName,
        role: input.role,
        outletId: input.outletId === undefined ? null : input.outletId,
        ...buildAvatarFields({
          avatarPreset: 'preset-01',
          avatarObjectKey: null,
          organizationId,
          userId,
        }),
        avatarObjectKey: null,
      }
      members.set(id, member)
      const { avatarObjectKey: _ignored, ...dto } = member
      recordAudit({
        organizationId,
        actor,
        action: 'create',
        entityType: 'member',
        entityId: id,
        afterData: dto,
      })
      return dto
    },

    async updateMember(organizationId, memberId, input: UpdateMemberInput, actor) {
      const existing = members.get(memberId)
      if (!existing || existing.organizationId !== organizationId) return null
      const updated = {
        ...existing,
        fullName: input.fullName !== undefined ? input.fullName : existing.fullName,
        email: input.email !== undefined ? input.email.toLowerCase() : existing.email,
        role: input.role !== undefined ? input.role : existing.role,
        outletId: input.outletId !== undefined ? input.outletId : existing.outletId,
      }
      members.set(memberId, updated)
      const user = users.get(existing.userId)
      if (user) {
        users.set(existing.userId, {
          ...user,
          fullName: updated.fullName,
          email: updated.email,
        })
      }
      const { avatarObjectKey: _ignored, ...dto } = updated
      recordAudit({
        organizationId,
        actor,
        action: 'update',
        entityType: 'member',
        entityId: memberId,
        beforeData: existing,
        afterData: dto,
      })
      return dto
    },

    async deleteMember(organizationId, memberId, actor): Promise<DeleteMemberResult> {
      const existing = members.get(memberId)
      if (!existing || existing.organizationId !== organizationId) {
        return { status: 'missing' }
      }
      members.delete(memberId)
      recordAudit({
        organizationId,
        actor,
        action: 'delete',
        entityType: 'member',
        entityId: memberId,
        beforeData: existing,
      })
      return {
        status: 'deleted',
        userId: existing.userId,
        avatarObjectKey: existing.avatarObjectKey,
        canDeleteAuthAccount: true,
      }
    },

    async listMembershipOutletBindings(userId): Promise<MembershipOutletBinding[]> {
      return [...members.values()]
        .filter((member) => member.userId === userId)
        .map((member) => ({
          organizationId: member.organizationId,
          role: member.role,
          outletId: member.outletId,
        }))
    },

    async createOrganization({ userId, email, fullName, input, actor }) {
      const existingUser = users.get(userId)
      if (!existingUser) {
        throw new RepositoryError('not_found', 'Pengguna tidak ditemukan')
      }

      const orgId = randomUUID()
      const createdAt = new Date()
      const org: MemoryOrganizationRecord = {
        id: orgId,
        name: input.name.trim(),
        currency: (input.currency ?? 'IDR').trim().toUpperCase(),
        currencyScale: input.currencyScale ?? 0,
        setupState: createInitialOrganizationSetupState(),
        createdAt,
      }
      organizations.set(orgId, org)

      const memberId = randomUUID()
      const normalizedEmail = (existingUser.email || email).trim().toLowerCase()
      const resolvedFullName = existingUser.fullName ?? fullName
      members.set(memberId, {
        id: memberId,
        organizationId: orgId,
        userId,
        email: normalizedEmail,
        fullName: resolvedFullName,
        role: 'owner',
        outletId: null,
        ...buildAvatarFields({
          avatarPreset: existingUser.avatarPreset,
          avatarObjectKey: existingUser.avatarObjectKey,
          organizationId: orgId,
          userId,
        }),
        avatarObjectKey: existingUser.avatarObjectKey,
      })

      activeOrganizationIds.set(userId, orgId)

      const organizationDto = {
        id: org.id,
        name: org.name,
        currency: org.currency,
        currencyScale: org.currencyScale,
        createdAt: org.createdAt.toISOString(),
      }

      recordAudit({
        organizationId: org.id,
        actor,
        action: 'create',
        entityType: 'organization',
        entityId: org.id,
        afterData: organizationDto,
      })

      return {
        organization: organizationDto,
        membership: {
          organizationId: org.id,
          organizationName: org.name,
          role: 'owner',
          outletId: null,
        },
        activeOrganizationId: org.id,
      }
    },

    async setActiveOrganization({ userId, organizationId }) {
      const hasMembership = [...members.values()].some(
        (member) => member.organizationId === organizationId && member.userId === userId,
      )
      if (!hasMembership) {
        throw new OrganizationError(403, 'forbidden', 'Anda tidak memiliki akses ke organisasi ini')
      }
      if (!users.has(userId)) {
        throw new RepositoryError('not_found', 'Pengguna tidak ditemukan')
      }
      activeOrganizationIds.set(userId, organizationId)
      return { activeOrganizationId: organizationId }
    },

    async getOrganizationSetupPending(organizationId) {
      const org = organizations.get(organizationId)
      return hasPendingOrganizationSetup(org?.setupState)
    },

    async getOrganizationSetupStatus(organizationId) {
      const org = organizations.get(organizationId)
      if (!org) {
        throw new RepositoryError('not_found', 'Organisasi tidak ditemukan')
      }
      return toWorkspaceSetupStatus(org.id, org.setupState)
    },

    async runOrganizationSetupStep({ organizationId, stepId, actor }) {
      const org = organizations.get(organizationId)
      if (!org) {
        throw new RepositoryError('not_found', 'Organisasi tidak ditemukan')
      }

      const currentState = org.setupState
      if (!currentState || !currentState.requiredSteps.includes(stepId)) {
        return {
          step: stepId,
          status: 'skipped',
          seededCount: 0,
          alreadySeeded: true,
          setup: toWorkspaceSetupStatus(organizationId, currentState),
        }
      }

      const existing = currentState.completedSteps[stepId]
      if (existing) {
        return {
          step: stepId,
          status: 'skipped',
          seededCount: existing.seededCount,
          alreadySeeded: true,
          setup: toWorkspaceSetupStatus(organizationId, currentState),
        }
      }

      const createdBy = actor?.userId ?? null
      const rows = buildDefaultDiscountVouchers({ organizationId, createdBy })
      const nowIso = new Date().toISOString()
      const inserted = rows.map((row) => ({
        ...row,
        id: randomUUID(),
        createdAt: nowIso,
        updatedAt: nowIso,
      }))
      storedVouchers.push(...inserted)

      for (const voucher of inserted) {
        recordAudit({
          organizationId,
          actor,
          action: 'create',
          entityType: 'voucher',
          entityId: voucher.id,
          afterData: voucher,
          metadata: {
            source: 'organization_onboarding_seed',
            step: stepId,
          },
        })
      }

      const nextState: OrganizationSetupState = {
        version: currentState.version,
        requiredSteps: currentState.requiredSteps,
        completedSteps: {
          ...currentState.completedSteps,
          [stepId]: {
            completedAt: nowIso,
            seededCount: inserted.length,
          },
        },
      }
      org.setupState = nextState

      return {
        step: stepId,
        status: 'seeded',
        seededCount: inserted.length,
        alreadySeeded: false,
        codes: inserted.map((row) => row.code),
        setup: toWorkspaceSetupStatus(organizationId, nextState),
      }
    },

    async createInvitation({ organizationId, invitedByUserId, input, actor }) {
      const org = organizations.get(organizationId)
      if (!org) {
        throw new RepositoryError('not_found', 'Organisasi tidak ditemukan')
      }

      const email = input.email.trim().toLowerCase()
      const existingMember = [...members.values()].find(
        (m) => m.organizationId === organizationId && m.email.toLowerCase() === email,
      )
      if (existingMember) {
        throw new RepositoryError(
          'conflict',
          'Pengguna dengan email ini sudah menjadi anggota organisasi',
        )
      }

      for (const [id, existingInvite] of invitations.entries()) {
        if (
          existingInvite.organizationId === organizationId &&
          existingInvite.email.toLowerCase() === email &&
          existingInvite.acceptedAt === null
        ) {
          invitations.delete(id)
        }
      }

      const inviteToken = generateInvitationToken()
      const tokenHash = await hashInvitationToken(inviteToken)
      const expiresInDays = input.expiresInDays ?? 7
      const createdAt = new Date()
      const expiresAt = new Date(createdAt.getTime() + expiresInDays * 86_400_000)
      const inviter = users.get(invitedByUserId)
      const invitedByName = actor?.fullName ?? inviter?.fullName ?? null

      const record: MemoryInvitationRecord = {
        id: randomUUID(),
        organizationId,
        email,
        tokenHash,
        role: input.role,
        invitedBy: invitedByUserId,
        invitedByName,
        expiresAt,
        acceptedAt: null,
        createdAt,
      }
      invitations.set(record.id, record)

      recordAudit({
        organizationId,
        actor,
        action: 'create',
        entityType: 'member',
        entityId: record.id,
        afterData: {
          invitationId: record.id,
          organizationId: record.organizationId,
          email: record.email,
          role: record.role,
          expiresAt: record.expiresAt.toISOString(),
        },
        metadata: { kind: 'organization_invitation' },
      })

      return {
        invitation: toInvitationSummary({
          ...record,
          organizationName: org.name,
        }),
        inviteToken,
      }
    },

    async listPendingInvitationsByEmail(email) {
      const normalizedEmail = email.trim().toLowerCase()
      const now = Date.now()
      return [...invitations.values()]
        .filter(
          (inv) =>
            inv.email.toLowerCase() === normalizedEmail &&
            inv.acceptedAt === null &&
            inv.expiresAt.getTime() > now,
        )
        .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime())
        .map((inv) => {
          const org = organizations.get(inv.organizationId)
          return toInvitationSummary({
            ...inv,
            organizationName: org?.name ?? `Organisasi ${inv.organizationId.slice(0, 8)}`,
          })
        })
    },

    async acceptInvitation({ userId, email, tokenHash, invitationId, actor }) {
      const existingUser = users.get(userId)
      if (!existingUser) {
        throw new InvitationError(404, 'not_found', 'Pengguna tidak ditemukan')
      }

      if (!tokenHash && !invitationId) {
        throw new InvitationError(
          400,
          'validation_error',
          'Berikan token undangan atau invitationId',
        )
      }

      const record = [...invitations.values()].find((inv) =>
        tokenHash ? inv.tokenHash === tokenHash : inv.id === invitationId,
      )
      if (!record) {
        throw new InvitationError(404, 'not_found', 'Undangan tidak ditemukan')
      }

      if (record.email.trim().toLowerCase() !== email.trim().toLowerCase()) {
        throw new InvitationError(
          403,
          'forbidden',
          'Email akun Anda tidak sesuai dengan undangan ini',
        )
      }

      if (record.acceptedAt !== null) {
        throw new InvitationError(409, 'conflict', 'Undangan sudah diterima sebelumnya')
      }

      if (record.expiresAt.getTime() <= Date.now()) {
        throw new InvitationError(410, 'invitation_expired', 'Undangan sudah kedaluwarsa')
      }

      const existingMembership = [...members.values()].find(
        (m) => m.organizationId === record.organizationId && m.userId === userId,
      )
      if (existingMembership) {
        throw new InvitationError(409, 'conflict', 'Anda sudah tergabung dalam organisasi ini')
      }

      const org = organizations.get(record.organizationId)
      const organizationName = org?.name ?? `Organisasi ${record.organizationId.slice(0, 8)}`
      const acceptedAt = new Date()
      record.acceptedAt = acceptedAt

      const memberId = randomUUID()
      const memberRecord: OrganizationMemberDTO & { avatarObjectKey: string | null } = {
        id: memberId,
        organizationId: record.organizationId,
        userId,
        email: existingUser.email,
        fullName: existingUser.fullName,
        role: record.role,
        outletId: null,
        ...buildAvatarFields({
          avatarPreset: existingUser.avatarPreset,
          avatarObjectKey: existingUser.avatarObjectKey,
          organizationId: record.organizationId,
          userId,
        }),
        avatarObjectKey: existingUser.avatarObjectKey,
      }
      members.set(memberId, memberRecord)
      activeOrganizationIds.set(userId, record.organizationId)

      recordAudit({
        organizationId: record.organizationId,
        actor,
        action: 'create',
        entityType: 'member',
        entityId: memberId,
        afterData: memberSnapshot(memberRecord),
        metadata: { kind: 'invitation_accepted', invitationId: record.id },
      })

      return {
        invitation: toInvitationSummary({
          ...record,
          organizationName,
        }),
        membership: {
          organizationId: record.organizationId,
          organizationName,
          role: record.role,
          outletId: null,
        },
        activeOrganizationId: record.organizationId,
      }
    },

    getPrincipalSnapshot(userId) {
      const user = users.get(userId)
      if (!user) return null
      const userMemberships = [...members.values()]
        .filter((m) => m.userId === userId)
        .map((m) => {
          const org = organizations.get(m.organizationId)
          return {
            organizationId: m.organizationId,
            organizationName: org?.name ?? `Organisasi ${m.organizationId.slice(0, 8)}`,
            role: m.role,
            outletId: m.outletId,
          }
        })
        .sort((left, right) => left.organizationName.localeCompare(right.organizationName))

      return {
        user: {
          id: user.userId,
          email: user.email,
          fullName: user.fullName,
          ...buildAvatarFields({
            avatarPreset: user.avatarPreset,
            avatarObjectKey: user.avatarObjectKey,
          }),
        },
        memberships: userMemberships,
        activeOrganizationId: activeOrganizationIds.get(userId) ?? null,
      }
    },

    listStoredInvitations() {
      return [...invitations.values()].map((inv) => ({
        id: inv.id,
        organizationId: inv.organizationId,
        email: inv.email,
        tokenHash: inv.tokenHash,
        role: inv.role,
        invitedBy: inv.invitedBy,
        expiresAt: inv.expiresAt,
        acceptedAt: inv.acceptedAt,
        createdAt: inv.createdAt,
      }))
    },

    listStoredVouchers(organizationId) {
      return storedVouchers.filter(
        (voucher) => organizationId === undefined || voucher.organizationId === organizationId,
      )
    },

    async listAuditLogs(organizationId, query) {
      const limit = query.limit ?? 10
      const offset = query.offset ?? 0
      const fromTs = query.from ? jakartaDayStart(query.from).getTime() : null
      const toTs = query.to ? jakartaNextDayStart(query.to).getTime() : null
      const filtered = auditLogs.filter((entry) => {
        if (entry.organizationId !== organizationId) return false
        if (query.entityType && entry.entityType !== query.entityType) return false
        if (query.action && entry.action !== query.action) return false
        if (query.actorUserId && entry.actorUserId !== query.actorUserId) return false
        if (query.entityId && entry.entityId !== query.entityId) return false
        const ts = new Date(entry.createdAt).getTime()
        if (fromTs !== null && ts < fromTs) return false
        if (toTs !== null && ts >= toTs) return false
        return true
      })
      return {
        items: filtered.slice(offset, offset + limit),
        limit,
        offset,
        total: filtered.length,
      }
    },

    customers: createMemoryCustomersRepository(),
    orders: createMemoryOrdersRepository({
      outlets: [],
      services: [],
      customers: [],
      paymentMethods: [],
    }),
    production: createMemoryProductionRepository(),
    deliveries: createMemoryDeliveriesRepository(),
    notifications: createMemoryNotificationsRepository(),
  }
}

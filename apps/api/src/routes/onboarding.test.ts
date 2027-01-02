import {
  AcceptInvitationResponseSchema,
  CreateInvitationResponseSchema,
  CreateOrganizationResponseSchema,
  InvitationListResponseSchema,
  RunWorkspaceSeedStepResponseSchema,
  WorkspaceSetupStatusSchema,
} from '@babehwash-laundry-beta/shared/contracts'
import { MeResponseDTOSchema } from '@babehwash-laundry-beta/shared/auth'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../app'
import {
  clearPrincipalCache,
  createDatabasePrincipalLookup,
  type PrincipalLookup,
} from '../auth/jwt'
import type { Database } from '../db/client'
import { createMemoryRepository, type MemoryAppRepository } from '../db/memory-repository'
import { hashInvitationToken } from '../repositories/invitations/token'

const OWNER_USER_ID = '11111111-1111-4111-8111-111111111111'
const MEMBER_USER_ID = '22222222-2222-4222-8222-222222222222'
const OTHER_USER_ID = '33333333-3333-4333-8333-333333333333'
const SEEDED_ORG_B_ID = '44444444-4444-4444-8444-444444444444'
const SEEDED_ORG_B_OWNER_ID = '55555555-5555-4555-8555-555555555555'
const UNRELATED_ORG_ID = '66666666-6666-4666-8666-666666666666'

function makeCachedPrincipalLookup(repository: MemoryAppRepository): PrincipalLookup {
  let currentUserId = OWNER_USER_ID

  const mockDb = {
    query: {
      users: {
        findFirst: async () => {
          const snapshot = repository.getPrincipalSnapshot(currentUserId)
          if (!snapshot) return null
          return {
            id: snapshot.user.id,
            email: snapshot.user.email,
            fullName: snapshot.user.fullName,
            avatarPreset: snapshot.user.avatarPreset,
            avatarObjectKey: null,
            activeOrganizationId: snapshot.activeOrganizationId,
          }
        },
      },
      memberships: {
        findMany: async () => {
          const snapshot = repository.getPrincipalSnapshot(currentUserId)
          if (!snapshot) return []
          return snapshot.memberships.map((m) => ({
            organizationId: m.organizationId,
            role: m.role,
            createdAt: new Date(0),
            organization: {
              id: m.organizationId,
              name: m.organizationName,
            },
          }))
        },
      },
    },
  } as unknown as Database

  const cachedLookup = createDatabasePrincipalLookup(mockDb, {
    cacheScope: 'onboarding-test',
    cacheTtlMs: 30_000,
  })

  return async ({ userId }) => {
    currentUserId = userId
    return cachedLookup({ userId })
  }
}

function makeTestApp(repository: MemoryAppRepository) {
  const lookup = makeCachedPrincipalLookup(repository)
  return createApp({
    repository,
    verifyAccessToken: async (token) => {
      if (token === 'token-owner') return lookup({ userId: OWNER_USER_ID })
      if (token === 'token-member') return lookup({ userId: MEMBER_USER_ID })
      if (token === 'token-other') return lookup({ userId: OTHER_USER_ID })
      if (token === 'token-orgb-owner') return lookup({ userId: SEEDED_ORG_B_OWNER_ID })
      return null
    },
  })
}

function authHeaders(token: string, json = false): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    ...(json ? { 'Content-Type': 'application/json' } : {}),
  }
}

beforeEach(() => {
  clearPrincipalCache()
})

afterEach(() => {
  clearPrincipalCache()
})

describe('tenant onboarding & organization invitations', () => {
  it('allows an un-onboarded user to create an organization as owner and updates principal cache / GET /me', async () => {
    const repository = createMemoryRepository({
      users: [
        {
          userId: OWNER_USER_ID,
          email: 'owner@babehwash.test',
          fullName: 'Raka Owner',
          activeOrganizationId: null,
        },
      ],
    })
    const app = makeTestApp(repository)

    // Unauthenticated request returns 401
    const unauth = await app.request('/organizations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Babehwash Kemang' }),
    })
    expect(unauth.status).toBe(401)

    // Initial GET /me has 0 memberships and null activeOrganizationId (populates principal cache)
    const meBeforeRes = await app.request('/me', {
      headers: authHeaders('token-owner'),
    })
    expect(meBeforeRes.status).toBe(200)
    const meBefore = MeResponseDTOSchema.parse(await meBeforeRes.json())
    expect(meBefore.memberships).toEqual([])
    expect(meBefore.activeOrganizationId).toBeNull()

    // Invalid body returns 400
    const badRes = await app.request('/organizations', {
      method: 'POST',
      headers: authHeaders('token-owner', true),
      body: JSON.stringify({ name: '   ' }),
    })
    expect(badRes.status).toBe(400)

    // Create new organization
    const createRes = await app.request('/organizations', {
      method: 'POST',
      headers: authHeaders('token-owner', true),
      body: JSON.stringify({
        name: 'Babehwash Kemang',
        currency: 'idr',
        currencyScale: 0,
      }),
    })
    expect(createRes.status).toBe(201)
    const created = CreateOrganizationResponseSchema.parse(await createRes.json())
    expect(created.organization.name).toBe('Babehwash Kemang')
    expect(created.organization.currency).toBe('IDR')
    expect(created.membership).toEqual({
      organizationId: created.organization.id,
      organizationName: 'Babehwash Kemang',
      role: 'owner',
      outletId: null,
    })
    expect(created.activeOrganizationId).toBe(created.organization.id)

    // Principal cache was invalidated, so GET /me & org-scoped routes reflect the new org immediately
    const meAfterRes = await app.request('/me', {
      headers: authHeaders('token-owner'),
    })
    expect(meAfterRes.status).toBe(200)
    const meAfter = MeResponseDTOSchema.parse(await meAfterRes.json())
    expect(meAfter.activeOrganizationId).toBe(created.organization.id)
    expect(meAfter.memberships).toEqual([
      {
        organizationId: created.organization.id,
        organizationName: 'Babehwash Kemang',
        role: 'owner',
        outletId: null,
      },
    ])

    // Existing org-scoped routes (e.g., GET /members) work immediately using invalidated cache
    const membersRes = await app.request(`/organizations/${created.organization.id}/members`, {
      headers: authHeaders('token-owner'),
    })
    expect(membersRes.status).toBe(200)
  })

  it('allows owner to invite a member with SHA-256 hashed token and member to accept via token or invitationId', async () => {
    const repository = createMemoryRepository({
      users: [
        {
          userId: OWNER_USER_ID,
          email: 'owner@babehwash.test',
          fullName: 'Raka Owner',
          activeOrganizationId: null,
        },
        {
          userId: MEMBER_USER_ID,
          email: 'kasir@babehwash.test',
          fullName: 'Siti Kasir',
          activeOrganizationId: null,
        },
        {
          userId: OTHER_USER_ID,
          email: 'other@babehwash.test',
          fullName: 'Budi Lain',
          activeOrganizationId: null,
        },
      ],
    })
    const app = makeTestApp(repository)

    // Owner creates org
    const orgRes = await app.request('/organizations', {
      method: 'POST',
      headers: authHeaders('token-owner', true),
      body: JSON.stringify({ name: 'Babehwash Ciputat' }),
    })
    expect(orgRes.status).toBe(201)
    const org = CreateOrganizationResponseSchema.parse(await orgRes.json())
    const orgId = org.organization.id

    // Warm principal cache for member before invitation is accepted
    const memberMeBefore = await app.request('/me', {
      headers: authHeaders('token-member'),
    })
    expect(memberMeBefore.status).toBe(200)
    expect(MeResponseDTOSchema.parse(await memberMeBefore.json()).memberships).toEqual([])

    // Owner creates invitation for member
    const inviteRes = await app.request(`/organizations/${orgId}/invitations`, {
      method: 'POST',
      headers: authHeaders('token-owner', true),
      body: JSON.stringify({
        email: 'KASIR@babehwash.test',
        role: 'cashier',
        expiresInDays: 7,
      }),
    })
    expect(inviteRes.status).toBe(201)
    const createdInvite = CreateInvitationResponseSchema.parse(await inviteRes.json())
    expect(createdInvite.invitation.email).toBe('kasir@babehwash.test')
    expect(createdInvite.invitation.role).toBe('cashier')
    expect(createdInvite.invitation.organizationName).toBe('Babehwash Ciputat')
    expect(createdInvite.invitation.acceptedAt).toBeNull()
    expect(createdInvite.inviteToken.length).toBeGreaterThan(20)

    // Verify stored invitation holds SHA-256 hash, NOT raw token
    const stored = repository.listStoredInvitations()
    expect(stored).toHaveLength(1)
    expect(stored[0]!.tokenHash).not.toBe(createdInvite.inviteToken)
    expect(stored[0]!.tokenHash).toBe(await hashInvitationToken(createdInvite.inviteToken))

    // Unrelated user sees no pending invitations
    const otherListRes = await app.request('/me/invitations', {
      headers: authHeaders('token-other'),
    })
    expect(otherListRes.status).toBe(200)
    expect(InvitationListResponseSchema.parse(await otherListRes.json()).items).toEqual([])

    // Invited member sees pending invitation
    const memberListRes = await app.request('/me/invitations', {
      headers: authHeaders('token-member'),
    })
    expect(memberListRes.status).toBe(200)
    const memberInvites = InvitationListResponseSchema.parse(await memberListRes.json())
    expect(memberInvites.items).toHaveLength(1)
    expect(memberInvites.items[0]!.id).toBe(createdInvite.invitation.id)

    // Email-mismatched user cannot accept
    const mismatchRes = await app.request('/invitations/accept', {
      method: 'POST',
      headers: authHeaders('token-other', true),
      body: JSON.stringify({ token: createdInvite.inviteToken }),
    })
    expect(mismatchRes.status).toBe(403)

    // Invited member accepts using raw token
    const acceptRes = await app.request('/invitations/accept', {
      method: 'POST',
      headers: authHeaders('token-member', true),
      body: JSON.stringify({ token: createdInvite.inviteToken }),
    })
    expect(acceptRes.status).toBe(200)
    const accepted = AcceptInvitationResponseSchema.parse(await acceptRes.json())
    expect(accepted.activeOrganizationId).toBe(orgId)
    expect(accepted.membership).toEqual({
      organizationId: orgId,
      organizationName: 'Babehwash Ciputat',
      role: 'cashier',
      outletId: null,
    })
    expect(accepted.invitation.acceptedAt).not.toBeNull()

    // Already-accepted invitation cannot be accepted again (409)
    const replayRes = await app.request('/invitations/accept', {
      method: 'POST',
      headers: authHeaders('token-member', true),
      body: JSON.stringify({ token: createdInvite.inviteToken }),
    })
    expect(replayRes.status).toBe(409)

    // Member GET /me immediately reflects new membership and activeOrganizationId
    const memberMeAfterRes = await app.request('/me', {
      headers: authHeaders('token-member'),
    })
    expect(memberMeAfterRes.status).toBe(200)
    const memberMeAfter = MeResponseDTOSchema.parse(await memberMeAfterRes.json())
    expect(memberMeAfter.activeOrganizationId).toBe(orgId)
    expect(memberMeAfter.memberships).toEqual([
      {
        organizationId: orgId,
        organizationName: 'Babehwash Ciputat',
        role: 'cashier',
        outletId: null,
      },
    ])

    // Cashier cannot create invitations in that organization (403)
    const cashierInviteRes = await app.request(`/organizations/${orgId}/invitations`, {
      method: 'POST',
      headers: authHeaders('token-member', true),
      body: JSON.stringify({ email: 'other@babehwash.test', role: 'viewer' }),
    })
    expect(cashierInviteRes.status).toBe(403)
  })

  it('rejects expired, unknown, and malformed invitation acceptance requests with explicit 4xx errors', async () => {
    const expiredToken = 'expired-raw-token-value'
    const expiredHash = await hashInvitationToken(expiredToken)

    const repository = createMemoryRepository({
      organizations: [{ id: SEEDED_ORG_B_ID, name: 'Babehwash Blok M' }],
      users: [
        {
          userId: MEMBER_USER_ID,
          email: 'kasir@babehwash.test',
          fullName: 'Siti Kasir',
          activeOrganizationId: null,
        },
      ],
      invitations: [
        {
          organizationId: SEEDED_ORG_B_ID,
          email: 'kasir@babehwash.test',
          tokenHash: expiredHash,
          role: 'cashier',
          expiresAt: new Date(Date.now() - 60_000),
        },
      ],
    })
    const app = makeTestApp(repository)

    // Expired invitation does not appear in GET /me/invitations
    const pendingRes = await app.request('/me/invitations', {
      headers: authHeaders('token-member'),
    })
    expect(pendingRes.status).toBe(200)
    expect(InvitationListResponseSchema.parse(await pendingRes.json()).items).toEqual([])

    // Accepting expired invitation fails with 410
    const expiredRes = await app.request('/invitations/accept', {
      method: 'POST',
      headers: authHeaders('token-member', true),
      body: JSON.stringify({ token: expiredToken }),
    })
    expect(expiredRes.status).toBe(410)

    // Unknown token fails with 404
    const missingRes = await app.request('/invitations/accept', {
      method: 'POST',
      headers: authHeaders('token-member', true),
      body: JSON.stringify({ token: 'nonexistent-token' }),
    })
    expect(missingRes.status).toBe(404)

    // Invalid body (neither token nor invitationId) fails with 400
    const emptyRes = await app.request('/invitations/accept', {
      method: 'POST',
      headers: authHeaders('token-member', true),
      body: JSON.stringify({}),
    })
    expect(emptyRes.status).toBe(400)
  })

  it('supports one account holding Owner in Org A and Member in Org B, and switching active organization', async () => {
    const repository = createMemoryRepository({
      organizations: [
        { id: SEEDED_ORG_B_ID, name: 'Babehwash Senopati' },
        { id: UNRELATED_ORG_ID, name: 'Organisasi Lain' },
      ],
      members: [
        {
          organizationId: SEEDED_ORG_B_ID,
          userId: SEEDED_ORG_B_OWNER_ID,
          email: 'orgb-owner@babehwash.test',
          fullName: 'Owner Org B',
          role: 'owner',
        },
      ],
      users: [
        {
          userId: OWNER_USER_ID,
          email: 'dual@babehwash.test',
          fullName: 'Dual Role User',
          activeOrganizationId: null,
        },
      ],
    })
    const app = makeTestApp(repository)

    // 1. User creates Org A -> becomes Owner of Org A
    const orgARes = await app.request('/organizations', {
      method: 'POST',
      headers: authHeaders('token-owner', true),
      body: JSON.stringify({ name: 'Babehwash Tebet' }),
    })
    expect(orgARes.status).toBe(201)
    const orgA = CreateOrganizationResponseSchema.parse(await orgARes.json())
    const orgAId = orgA.organization.id

    // 2. Owner of Org B invites the same user as cashier in Org B
    const inviteRes = await app.request(`/organizations/${SEEDED_ORG_B_ID}/invitations`, {
      method: 'POST',
      headers: authHeaders('token-orgb-owner', true),
      body: JSON.stringify({
        email: 'dual@babehwash.test',
        role: 'cashier',
      }),
    })
    expect(inviteRes.status).toBe(201)
    const createdInvite = CreateInvitationResponseSchema.parse(await inviteRes.json())

    // 3. User accepts Org B invitation via invitationId from GET /me/invitations
    const myInvitesRes = await app.request('/me/invitations', {
      headers: authHeaders('token-owner'),
    })
    expect(myInvitesRes.status).toBe(200)
    const myInvites = InvitationListResponseSchema.parse(await myInvitesRes.json())
    expect(myInvites.items).toHaveLength(1)

    const acceptRes = await app.request('/invitations/accept', {
      method: 'POST',
      headers: authHeaders('token-owner', true),
      body: JSON.stringify({ invitationId: createdInvite.invitation.id }),
    })
    expect(acceptRes.status).toBe(200)
    const accepted = AcceptInvitationResponseSchema.parse(await acceptRes.json())
    expect(accepted.activeOrganizationId).toBe(SEEDED_ORG_B_ID)

    // 4. GET /me reflects Owner in Org A and Cashier in Org B
    const meDualRes = await app.request('/me', {
      headers: authHeaders('token-owner'),
    })
    expect(meDualRes.status).toBe(200)
    const meDual = MeResponseDTOSchema.parse(await meDualRes.json())
    expect(meDual.activeOrganizationId).toBe(SEEDED_ORG_B_ID)
    expect(meDual.memberships).toHaveLength(2)
    expect(meDual.memberships).toEqual(
      expect.arrayContaining([
        {
          organizationId: orgAId,
          organizationName: 'Babehwash Tebet',
          role: 'owner',
          outletId: null,
        },
        {
          organizationId: SEEDED_ORG_B_ID,
          organizationName: 'Babehwash Senopati',
          role: 'cashier',
          outletId: null,
        },
      ]),
    )

    // 5. Switch active organization back to Org A
    const switchToARes = await app.request(`/organizations/${orgAId}/switch`, {
      method: 'POST',
      headers: authHeaders('token-owner'),
    })
    expect(switchToARes.status).toBe(200)
    expect(await switchToARes.json()).toEqual({ activeOrganizationId: orgAId })

    const meAfterSwitchARes = await app.request('/me', {
      headers: authHeaders('token-owner'),
    })
    expect(MeResponseDTOSchema.parse(await meAfterSwitchARes.json()).activeOrganizationId).toBe(
      orgAId,
    )

    // 6. Switch active organization to Org B
    const switchToBRes = await app.request(`/organizations/${SEEDED_ORG_B_ID}/switch`, {
      method: 'POST',
      headers: authHeaders('token-owner'),
    })
    expect(switchToBRes.status).toBe(200)
    expect(await switchToBRes.json()).toEqual({ activeOrganizationId: SEEDED_ORG_B_ID })

    // 7. Reject switching to invalid UUID (400) and non-member organization (403)
    const invalidSwitchRes = await app.request('/organizations/not-a-uuid/switch', {
      method: 'POST',
      headers: authHeaders('token-owner'),
    })
    expect(invalidSwitchRes.status).toBe(400)

    const forbiddenSwitchRes = await app.request(`/organizations/${UNRELATED_ORG_ID}/switch`, {
      method: 'POST',
      headers: authHeaders('token-owner'),
    })
    expect(forbiddenSwitchRes.status).toBe(403)
  })

  it('defers seeding until POST /setup/steps/discounts, enforces RBAC, and stays idempotent', async () => {
    const repository = createMemoryRepository({
      users: [
        {
          userId: OWNER_USER_ID,
          email: 'owner@babehwash.test',
          fullName: 'Raka Owner',
          activeOrganizationId: null,
        },
        {
          userId: MEMBER_USER_ID,
          email: 'kasir@babehwash.test',
          fullName: 'Siti Kasir',
          activeOrganizationId: null,
        },
      ],
    })
    const app = makeTestApp(repository)

    // 1. Create new organization -> setupPending is true, 0 vouchers seeded yet
    const orgRes = await app.request('/organizations', {
      method: 'POST',
      headers: authHeaders('token-owner', true),
      body: JSON.stringify({ name: 'Babehwash Menteng' }),
    })
    expect(orgRes.status).toBe(201)
    const orgId = CreateOrganizationResponseSchema.parse(await orgRes.json()).organization.id
    expect(repository.listStoredVouchers(orgId)).toHaveLength(0)

    const mePending = MeResponseDTOSchema.parse(
      await (await app.request('/me', { headers: authHeaders('token-owner') })).json(),
    )
    expect(mePending.setupPending).toBe(true)

    const statusBefore = WorkspaceSetupStatusSchema.parse(
      await (
        await app.request(`/organizations/${orgId}/setup`, {
          headers: authHeaders('token-owner'),
        })
      ).json(),
    )
    expect(statusBefore.needsSetup).toBe(true)
    expect(statusBefore.totalSteps).toBe(1)
    expect(statusBefore.completedSteps).toBe(0)
    expect(statusBefore.steps[0]?.id).toBe('discounts')
    expect(statusBefore.steps[0]?.status).toBe('pending')

    // 2. Cashier invited into pending org sees setupPending, can GET /setup, cannot POST /setup/steps/discounts
    const inviteRes = await app.request(`/organizations/${orgId}/invitations`, {
      method: 'POST',
      headers: authHeaders('token-owner', true),
      body: JSON.stringify({ email: 'kasir@babehwash.test', role: 'cashier' }),
    })
    const invite = CreateInvitationResponseSchema.parse(await inviteRes.json())
    await app.request('/invitations/accept', {
      method: 'POST',
      headers: authHeaders('token-member', true),
      body: JSON.stringify({ token: invite.inviteToken }),
    })

    const memberMePending = MeResponseDTOSchema.parse(
      await (await app.request('/me', { headers: authHeaders('token-member') })).json(),
    )
    expect(memberMePending.setupPending).toBe(true)

    const memberStatusRes = await app.request(`/organizations/${orgId}/setup`, {
      headers: authHeaders('token-member'),
    })
    expect(memberStatusRes.status).toBe(200)

    const memberRunRes = await app.request(`/organizations/${orgId}/setup/steps/discounts`, {
      method: 'POST',
      headers: authHeaders('token-member'),
    })
    expect(memberRunRes.status).toBe(403)

    // 3. Invalid step ID returns 400
    const badStepRes = await app.request(`/organizations/${orgId}/setup/steps/unknown`, {
      method: 'POST',
      headers: authHeaders('token-owner'),
    })
    expect(badStepRes.status).toBe(400)

    // 4. Owner runs setup step concurrently -> seeded once, skipped once, 5 vouchers total
    const [runA, runB] = await Promise.all([
      app.request(`/organizations/${orgId}/setup/steps/discounts`, {
        method: 'POST',
        headers: authHeaders('token-owner'),
      }),
      app.request(`/organizations/${orgId}/setup/steps/discounts`, {
        method: 'POST',
        headers: authHeaders('token-owner'),
      }),
    ])
    expect(runA.status).toBe(200)
    expect(runB.status).toBe(200)
    const parsedA = RunWorkspaceSeedStepResponseSchema.parse(await runA.json())
    const parsedB = RunWorkspaceSeedStepResponseSchema.parse(await runB.json())
    const statuses = [parsedA.status, parsedB.status].sort()
    expect(statuses).toEqual(['seeded', 'skipped'])

    const seededRun = parsedA.status === 'seeded' ? parsedA : parsedB
    expect(seededRun.alreadySeeded).toBe(false)
    expect(seededRun.seededCount).toBe(5)
    expect(seededRun.codes).toHaveLength(5)
    expect(seededRun.setup.needsSetup).toBe(false)

    const storedVouchers = repository.listStoredVouchers(orgId)
    expect(storedVouchers).toHaveLength(5)
    const prefix = storedVouchers[0]!.code.slice(0, 3)
    expect(prefix).toMatch(/^[A-Z]{3}$/)
    expect(storedVouchers.map((v) => v.code)).toEqual([
      `${prefix}DISC10`,
      `${prefix}DISC20`,
      `${prefix}DISC30`,
      `${prefix}DISC40`,
      `${prefix}DISC50`,
    ])

    const auditPage = await repository.listAuditLogs(orgId, {
      entityType: 'voucher',
      action: 'create',
      limit: 10,
      offset: 0,
    })
    expect(auditPage.total).toBe(5)
    for (const entry of auditPage.items) {
      expect(entry.metadata).toEqual({
        source: 'organization_onboarding_seed',
        step: 'discounts',
      })
    }

    // 5. GET /me omits setupPending once complete (for both owner and member)
    const ownerMeDoneRaw = (await (
      await app.request('/me', { headers: authHeaders('token-owner') })
    ).json()) as Record<string, unknown>
    expect(ownerMeDoneRaw.setupPending).toBeUndefined()

    const memberMeDoneRaw = (await (
      await app.request('/me', { headers: authHeaders('token-member') })
    ).json()) as Record<string, unknown>
    expect(memberMeDoneRaw.setupPending).toBeUndefined()
  })

  it('never backfills legacy organizations and scopes setupPending to the active organization', async () => {
    const repository = createMemoryRepository({
      organizations: [{ id: SEEDED_ORG_B_ID, name: 'Babehwash Legacy' }],
      members: [
        {
          organizationId: SEEDED_ORG_B_ID,
          userId: OWNER_USER_ID,
          email: 'owner@babehwash.test',
          fullName: 'Raka Owner',
          role: 'owner',
        },
      ],
      users: [
        {
          userId: OWNER_USER_ID,
          email: 'owner@babehwash.test',
          fullName: 'Raka Owner',
          activeOrganizationId: SEEDED_ORG_B_ID,
        },
      ],
    })
    const app = makeTestApp(repository)

    // Legacy org omits setupPending on GET /me
    const legacyMeRaw = (await (
      await app.request('/me', { headers: authHeaders('token-owner') })
    ).json()) as Record<string, unknown>
    expect(legacyMeRaw.setupPending).toBeUndefined()

    // Legacy org reports needsSetup: false and skips seeding without inserting vouchers
    const legacyStatus = WorkspaceSetupStatusSchema.parse(
      await (
        await app.request(`/organizations/${SEEDED_ORG_B_ID}/setup`, {
          headers: authHeaders('token-owner'),
        })
      ).json(),
    )
    expect(legacyStatus).toEqual({
      organizationId: SEEDED_ORG_B_ID,
      needsSetup: false,
      totalSteps: 0,
      completedSteps: 0,
      steps: [],
    })

    const legacySkip = RunWorkspaceSeedStepResponseSchema.parse(
      await (
        await app.request(`/organizations/${SEEDED_ORG_B_ID}/setup/steps/discounts`, {
          method: 'POST',
          headers: authHeaders('token-owner'),
        })
      ).json(),
    )
    expect(legacySkip.status).toBe('skipped')
    expect(legacySkip.seededCount).toBe(0)
    expect(legacySkip.alreadySeeded).toBe(true)
    expect(repository.listStoredVouchers(SEEDED_ORG_B_ID)).toHaveLength(0)

    // Create a new org (switches active org to the new org) -> setupPending becomes true
    const newOrgRes = await app.request('/organizations', {
      method: 'POST',
      headers: authHeaders('token-owner', true),
      body: JSON.stringify({ name: 'Babehwash Baru' }),
    })
    const newOrgId = CreateOrganizationResponseSchema.parse(await newOrgRes.json()).organization.id
    expect(
      MeResponseDTOSchema.parse(
        await (await app.request('/me', { headers: authHeaders('token-owner') })).json(),
      ).setupPending,
    ).toBe(true)

    // Switch back to legacy org -> setupPending is omitted again
    await app.request(`/organizations/${SEEDED_ORG_B_ID}/switch`, {
      method: 'POST',
      headers: authHeaders('token-owner'),
    })
    const switchedBackRaw = (await (
      await app.request('/me', { headers: authHeaders('token-owner') })
    ).json()) as Record<string, unknown>
    expect(switchedBackRaw.activeOrganizationId).toBe(SEEDED_ORG_B_ID)
    expect(switchedBackRaw.setupPending).toBeUndefined()

    // Switch back to new org -> still pending until setup runs
    await app.request(`/organizations/${newOrgId}/switch`, {
      method: 'POST',
      headers: authHeaders('token-owner'),
    })
    expect(
      MeResponseDTOSchema.parse(
        await (await app.request('/me', { headers: authHeaders('token-owner') })).json(),
      ).setupPending,
    ).toBe(true)
  })
})

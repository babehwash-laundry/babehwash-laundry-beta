import {
  createInitialOrganizationSetupState,
  hasPendingOrganizationSetup,
  toWorkspaceSetupStatus,
} from '@babehwash-laundry-beta/shared/contracts'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_DISCOUNT_PERCENTS,
  buildDefaultDiscountVouchers,
  generateDiscountSlugPrefix,
} from './defaultVouchers'

const ORG_ID = '11111111-1111-4111-8111-111111111111'
const USER_ID = '22222222-2222-4222-8222-222222222222'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('default discount voucher builder', () => {
  it('generates a 3-character uppercase A-Z prefix with rejection sampling', () => {
    const spy = vi.spyOn(crypto, 'getRandomValues').mockImplementation((array) => {
      const bytes = array as Uint8Array
      // 234..255 must be rejected to avoid modulo bias (26 * 9 = 234).
      bytes.set([234, 255, 0, 235, 1, 25, 10, 11])
      return array
    })

    const prefix = generateDiscountSlugPrefix()
    expect(spy).toHaveBeenCalledTimes(1)
    expect(prefix).toBe('ABZ')
  })

  it('produces valid uppercase A-Z prefixes across repeated invocations', () => {
    for (let i = 0; i < 50; i += 1) {
      expect(generateDiscountSlugPrefix()).toMatch(/^[A-Z]{3}$/)
    }
  })

  it('builds 5 active percent discount vouchers sharing one prefix', () => {
    const rows = buildDefaultDiscountVouchers({
      organizationId: ORG_ID,
      createdBy: USER_ID,
      prefix: 'bwk',
    })

    expect(rows).toHaveLength(DEFAULT_DISCOUNT_PERCENTS.length)
    expect(rows).toEqual(
      DEFAULT_DISCOUNT_PERCENTS.map((percent) => ({
        organizationId: ORG_ID,
        code: `BWKDISC${percent}`,
        name: `Diskon ${percent}%`,
        voucherType: 'percent',
        value: percent,
        minOrderAmount: null,
        maxDiscountAmount: null,
        validFrom: null,
        validTo: null,
        isActive: true,
        createdBy: USER_ID,
        updatedBy: USER_ID,
      })),
    )
  })

  it('auto-generates one shared random prefix when omitted', () => {
    const rows = buildDefaultDiscountVouchers({
      organizationId: ORG_ID,
      createdBy: null,
    })

    expect(rows).toHaveLength(5)
    const prefixes = new Set(rows.map((row) => row.code.slice(0, 3)))
    expect(prefixes.size).toBe(1)
    const [prefix] = prefixes
    expect(prefix).toMatch(/^[A-Z]{3}$/)
    expect(rows.map((row) => row.code)).toEqual([
      `${prefix}DISC10`,
      `${prefix}DISC20`,
      `${prefix}DISC30`,
      `${prefix}DISC40`,
      `${prefix}DISC50`,
    ])
  })
})

describe('workspace setup state helpers', () => {
  it('treats null state as legacy organization without setup', () => {
    expect(hasPendingOrganizationSetup(null)).toBe(false)
    expect(toWorkspaceSetupStatus(ORG_ID, null)).toEqual({
      organizationId: ORG_ID,
      needsSetup: false,
      totalSteps: 0,
      completedSteps: 0,
      steps: [],
    })
  })

  it('transitions from pending to complete as steps are recorded', () => {
    const initial = createInitialOrganizationSetupState()
    expect(hasPendingOrganizationSetup(initial)).toBe(true)

    const pendingStatus = toWorkspaceSetupStatus(ORG_ID, initial)
    expect(pendingStatus.needsSetup).toBe(true)
    expect(pendingStatus.totalSteps).toBe(1)
    expect(pendingStatus.completedSteps).toBe(0)
    expect(pendingStatus.steps).toEqual([
      {
        id: 'discounts',
        label: 'Voucher diskon',
        description: 'Menyiapkan 5 kupon diskon persen (10%–50%) untuk POS.',
        status: 'pending',
        seededCount: 0,
        completedAt: null,
      },
    ])

    const completedAt = '2027-01-02T15:00:00.000Z'
    const doneState = {
      ...initial,
      completedSteps: {
        discounts: { completedAt, seededCount: 5 },
      },
    }
    expect(hasPendingOrganizationSetup(doneState)).toBe(false)

    const doneStatus = toWorkspaceSetupStatus(ORG_ID, doneState)
    expect(doneStatus.needsSetup).toBe(false)
    expect(doneStatus.completedSteps).toBe(1)
    expect(doneStatus.steps[0]).toMatchObject({
      id: 'discounts',
      status: 'done',
      seededCount: 5,
      completedAt,
    })
  })
})

import type { WorkspaceSetupStatus } from '@babehwash-laundry-beta/shared/contracts'
import { describe, expect, it } from 'vitest'
import {
  buildSetupStepViewItems,
  calculateSetupProgressPercent,
  formatSeededCountLabel,
  resolveNextPendingStep,
} from './setup'

function makeSetupStatus(overrides: Partial<WorkspaceSetupStatus> = {}): WorkspaceSetupStatus {
  return {
    organizationId: '11111111-1111-4111-8111-111111111111',
    needsSetup: true,
    totalSteps: 1,
    completedSteps: 0,
    steps: [
      {
        id: 'discounts',
        label: 'Voucher diskon',
        description: 'Menyiapkan 5 kupon diskon persen (10%–50%) untuk POS.',
        status: 'pending',
        seededCount: 0,
        completedAt: null,
      },
    ],
    ...overrides,
  }
}

describe('calculateSetupProgressPercent', () => {
  it('returns 0 when status has not loaded yet', () => {
    expect(calculateSetupProgressPercent([], { loaded: false })).toBe(0)
  })

  it('returns 100 when loaded with zero required steps (legacy org)', () => {
    expect(calculateSetupProgressPercent([], { loaded: true })).toBe(100)
  })

  it('returns 0 for pending or errored single step and 40 while running', () => {
    expect(calculateSetupProgressPercent([{ status: 'pending' }])).toBe(0)
    expect(calculateSetupProgressPercent([{ status: 'error' }])).toBe(0)
    expect(calculateSetupProgressPercent([{ status: 'running' }])).toBe(40)
    expect(calculateSetupProgressPercent([{ status: 'done' }])).toBe(100)
  })

  it('computes multi-step progress accurately and caps incomplete runs below 100', () => {
    expect(calculateSetupProgressPercent([{ status: 'done' }, { status: 'pending' }])).toBe(50)
    expect(calculateSetupProgressPercent([{ status: 'done' }, { status: 'running' }])).toBe(70)
    expect(calculateSetupProgressPercent([{ status: 'done' }, { status: 'error' }])).toBe(50)
    expect(calculateSetupProgressPercent([{ status: 'done' }, { status: 'done' }])).toBe(100)
  })
})

describe('resolveNextPendingStep', () => {
  it('returns null when setup is missing or all steps are done', () => {
    expect(resolveNextPendingStep(null)).toBeNull()
    expect(resolveNextPendingStep(undefined)).toBeNull()

    const completed = makeSetupStatus({
      needsSetup: false,
      completedSteps: 1,
      steps: [
        {
          id: 'discounts',
          label: 'Voucher diskon',
          description: 'Menyiapkan 5 kupon diskon persen (10%–50%) untuk POS.',
          status: 'done',
          seededCount: 5,
          completedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
    })
    expect(resolveNextPendingStep(completed)).toBeNull()
  })

  it('returns the first pending step in order', () => {
    const status = makeSetupStatus()
    expect(resolveNextPendingStep(status)?.id).toBe('discounts')
  })
})

describe('buildSetupStepViewItems', () => {
  it('returns empty array when setup is null', () => {
    expect(buildSetupStepViewItems(null, null, null)).toEqual([])
  })

  it('maps pending, running, error, and done transitions accurately', () => {
    const pendingStatus = makeSetupStatus()

    expect(buildSetupStepViewItems(pendingStatus, null, null)[0]).toMatchObject({
      id: 'discounts',
      status: 'pending',
      seededCount: 0,
      errorMessage: null,
    })

    expect(buildSetupStepViewItems(pendingStatus, 'discounts', null)[0]).toMatchObject({
      id: 'discounts',
      status: 'running',
      errorMessage: null,
    })

    expect(
      buildSetupStepViewItems(pendingStatus, null, {
        id: 'discounts',
        message: 'Koneksi putus',
      })[0],
    ).toMatchObject({
      id: 'discounts',
      status: 'error',
      errorMessage: 'Koneksi putus',
    })

    const doneStatus = makeSetupStatus({
      needsSetup: false,
      completedSteps: 1,
      steps: [
        {
          id: 'discounts',
          label: 'Voucher diskon',
          description: 'Menyiapkan 5 kupon diskon persen (10%–50%) untuk POS.',
          status: 'done',
          seededCount: 5,
          completedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
    })

    expect(
      buildSetupStepViewItems(doneStatus, 'discounts', {
        id: 'discounts',
        message: 'Stale error',
      })[0],
    ).toMatchObject({
      id: 'discounts',
      status: 'done',
      seededCount: 5,
      errorMessage: null,
    })
  })
})

describe('formatSeededCountLabel', () => {
  it('formats positive counts as data count and zero as Selesai', () => {
    expect(formatSeededCountLabel(5)).toBe('5 data')
    expect(formatSeededCountLabel(0)).toBe('Selesai')
  })
})

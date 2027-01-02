import {
  RunWorkspaceSeedStepResponseSchema,
  WorkspaceSetupStatusSchema,
  type RunWorkspaceSeedStepResponse,
  type WorkspaceSeedStepId,
  type WorkspaceSeedStepStatus,
  type WorkspaceSetupStatus,
} from '@babehwash-laundry-beta/shared/contracts'
import { queryOptions } from '@tanstack/react-query'
import { apiCall, resolveOrganizationEndpoint } from '@/services/http'

export type SetupStepRuntimeStatus = 'pending' | 'running' | 'done' | 'error'

export type WorkspaceSetupPhase = 'loading' | 'running' | 'finalizing' | 'complete' | 'error'

export type SetupStepViewItem = {
  id: WorkspaceSeedStepId
  label: string
  description: string
  status: SetupStepRuntimeStatus
  seededCount: number
  completedAt: string | null
  errorMessage: string | null
}

export type SetupFailedStepState = {
  id: WorkspaceSeedStepId
  message: string
}

export const workspaceSetupQueryKey = (organizationId: string) => ['setup', organizationId] as const

/** Fetches persisted workspace setup progress for an organization (`GET /api/organizations/:id/setup`). */
export async function fetchWorkspaceSetupStatus(
  organizationId?: string | null,
): Promise<WorkspaceSetupStatus> {
  return await apiCall({
    url: resolveOrganizationEndpoint({ path: '/setup', organizationId }),
    schema: WorkspaceSetupStatusSchema,
    init: { method: 'GET' },
    fallbackErrorMessage: 'Gagal memeriksa status penyiapan organisasi.',
  })
}

/** Runs one workspace seeding step sequentially (`POST /api/organizations/:id/setup/steps/:stepId`). */
export async function runWorkspaceSetupStep(
  stepId: WorkspaceSeedStepId,
  organizationId?: string | null,
): Promise<RunWorkspaceSeedStepResponse> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/setup/steps/${encodeURIComponent(stepId)}`,
      organizationId,
    }),
    schema: RunWorkspaceSeedStepResponseSchema,
    init: { method: 'POST' },
    fallbackErrorMessage: 'Gagal menyiapkan data awal organisasi.',
  })
}

/** TanStack Query options for fetching workspace setup status. */
export function workspaceSetupQueryOptions(organizationId: string, enabled = true) {
  return queryOptions({
    queryKey: workspaceSetupQueryKey(organizationId),
    enabled: enabled && organizationId.length > 0,
    queryFn: () => fetchWorkspaceSetupStatus(organizationId),
    staleTime: 0,
    gcTime: 30_000,
  })
}

/** Returns the first pending step from server status, or null when nothing remains. */
export function resolveNextPendingStep(
  setup: WorkspaceSetupStatus | null | undefined,
): WorkspaceSeedStepStatus | null {
  if (!setup) return null
  return setup.steps.find((step) => step.status === 'pending') ?? null
}

/** Merges server step status with transient client running/error states for UI rendering. */
export function buildSetupStepViewItems(
  setup: WorkspaceSetupStatus | null | undefined,
  activeStepId: WorkspaceSeedStepId | null,
  failedStep: SetupFailedStepState | null,
): SetupStepViewItem[] {
  if (!setup) return []
  return setup.steps.map((step) => {
    if (step.status === 'done') {
      return {
        id: step.id,
        label: step.label,
        description: step.description,
        status: 'done',
        seededCount: step.seededCount,
        completedAt: step.completedAt,
        errorMessage: null,
      }
    }
    if (failedStep && failedStep.id === step.id) {
      return {
        id: step.id,
        label: step.label,
        description: step.description,
        status: 'error',
        seededCount: step.seededCount,
        completedAt: step.completedAt,
        errorMessage: failedStep.message,
      }
    }
    if (activeStepId === step.id) {
      return {
        id: step.id,
        label: step.label,
        description: step.description,
        status: 'running',
        seededCount: step.seededCount,
        completedAt: step.completedAt,
        errorMessage: null,
      }
    }
    return {
      id: step.id,
      label: step.label,
      description: step.description,
      status: 'pending',
      seededCount: step.seededCount,
      completedAt: step.completedAt,
      errorMessage: null,
    }
  })
}

const RUNNING_STEP_PROGRESS_WEIGHT = 0.4

/** Calculates rounded progress percentage (0..100) from step runtime states. */
export function calculateSetupProgressPercent(
  steps: ReadonlyArray<{ status: SetupStepRuntimeStatus }>,
  options?: { loaded?: boolean },
): number {
  const loaded = options?.loaded ?? true
  if (!loaded) return 0
  if (steps.length === 0) return 100

  let doneCount = 0
  let runningCount = 0
  for (const step of steps) {
    if (step.status === 'done') doneCount += 1
    else if (step.status === 'running') runningCount += 1
  }

  if (doneCount === steps.length) return 100

  const weighted = ((doneCount + runningCount * RUNNING_STEP_PROGRESS_WEIGHT) / steps.length) * 100
  return Math.min(99, Math.max(0, Math.round(weighted)))
}

/** Formats seeded record count for the completed step badge. */
export function formatSeededCountLabel(seededCount: number): string {
  return seededCount > 0 ? `${seededCount} data` : 'Selesai'
}

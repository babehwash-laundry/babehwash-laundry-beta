import { z } from 'zod/v4-mini'

export const WORKSPACE_SEED_STEP_LIST = ['discounts'] as const

export type WorkspaceSeedStepId = (typeof WORKSPACE_SEED_STEP_LIST)[number]

export const WorkspaceSeedStepIdSchema = Object.assign(z.literal('discounts'), {
  options: WORKSPACE_SEED_STEP_LIST,
})

export const WORKSPACE_SEED_STEP_META: Record<
  WorkspaceSeedStepId,
  { label: string; description: string }
> = {
  discounts: {
    label: 'Voucher diskon',
    description: 'Menyiapkan 5 kupon diskon persen (10%–50%) untuk POS.',
  },
}

export const OrganizationSetupStepCompletionSchema = z.object({
  completedAt: z.string(),
  seededCount: z.number().check(z.int(), z.minimum(0)),
})

export type OrganizationSetupStepCompletion = z.infer<typeof OrganizationSetupStepCompletionSchema>

export const OrganizationSetupStateSchema = z.object({
  version: z.literal(1),
  requiredSteps: z.array(WorkspaceSeedStepIdSchema),
  completedSteps: z.record(z.string(), OrganizationSetupStepCompletionSchema),
})

export type OrganizationSetupState = z.infer<typeof OrganizationSetupStateSchema>

export const WorkspaceSeedStepStatusSchema = z.object({
  id: WorkspaceSeedStepIdSchema,
  label: z.string(),
  description: z.string(),
  status: z.union([z.literal('pending'), z.literal('done')]),
  seededCount: z.number().check(z.int(), z.minimum(0)),
  completedAt: z.nullable(z.string()),
})

export type WorkspaceSeedStepStatus = z.infer<typeof WorkspaceSeedStepStatusSchema>

export const WorkspaceSetupStatusSchema = z.object({
  organizationId: z.uuid(),
  needsSetup: z.boolean(),
  totalSteps: z.number().check(z.int(), z.minimum(0)),
  completedSteps: z.number().check(z.int(), z.minimum(0)),
  steps: z.array(WorkspaceSeedStepStatusSchema),
})

export type WorkspaceSetupStatus = z.infer<typeof WorkspaceSetupStatusSchema>

export const RunWorkspaceSeedStepResponseSchema = z.object({
  step: WorkspaceSeedStepIdSchema,
  status: z.union([z.literal('seeded'), z.literal('skipped')]),
  seededCount: z.number().check(z.int(), z.minimum(0)),
  alreadySeeded: z.boolean(),
  codes: z.optional(z.array(z.string())),
  setup: WorkspaceSetupStatusSchema,
})

export type RunWorkspaceSeedStepResponse = z.infer<typeof RunWorkspaceSeedStepResponseSchema>

/** Builds the initial pending setup state persisted on newly created organizations. */
export function createInitialOrganizationSetupState(): OrganizationSetupState {
  return {
    version: 1,
    requiredSteps: [...WORKSPACE_SEED_STEP_LIST],
    completedSteps: {},
  }
}

/** Returns true when an organization has at least one required setup step not yet completed. */
export function hasPendingOrganizationSetup(
  state: OrganizationSetupState | null | undefined,
): boolean {
  if (!state) return false
  return state.requiredSteps.some((stepId) => !state.completedSteps[stepId])
}

/** Derives the API/UI setup status view from a nullable persisted organization setup state. */
export function toWorkspaceSetupStatus(
  organizationId: string,
  state: OrganizationSetupState | null | undefined,
): WorkspaceSetupStatus {
  if (!state) {
    return {
      organizationId,
      needsSetup: false,
      totalSteps: 0,
      completedSteps: 0,
      steps: [],
    }
  }

  const steps: WorkspaceSeedStepStatus[] = state.requiredSteps.map((stepId) => {
    const meta = WORKSPACE_SEED_STEP_META[stepId]
    const completion = state.completedSteps[stepId]
    if (completion) {
      return {
        id: stepId,
        label: meta.label,
        description: meta.description,
        status: 'done',
        seededCount: completion.seededCount,
        completedAt: completion.completedAt,
      }
    }
    return {
      id: stepId,
      label: meta.label,
      description: meta.description,
      status: 'pending',
      seededCount: 0,
      completedAt: null,
    }
  })

  const completedSteps = steps.filter((step) => step.status === 'done').length

  return {
    organizationId,
    needsSetup: completedSteps < steps.length,
    totalSteps: steps.length,
    completedSteps,
    steps,
  }
}

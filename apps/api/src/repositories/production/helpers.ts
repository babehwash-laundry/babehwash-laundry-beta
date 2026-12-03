import {
  PRODUCTION_STAGE_LIST,
  type OrderStatusDTO,
  type ProductionStageDTO,
} from '@babehwash-laundry-beta/shared/contracts'

/** Merges workflow steps from order lines into canonical production stage order. */
export function mergeRequiredStages(workflowStepList: readonly string[][]): ProductionStageDTO[] {
  const enabled = new Set<string>()
  for (const stepList of workflowStepList) {
    for (const step of stepList) {
      enabled.add(step)
    }
  }

  return PRODUCTION_STAGE_LIST.filter((stage) => enabled.has(stage))
}

/** Splits required stages into completed vs remaining based on logged stages. */
export function splitStageProgress({
  requiredStages,
  completedStages,
}: {
  requiredStages: readonly ProductionStageDTO[]
  completedStages: readonly ProductionStageDTO[]
}): {
  completedStages: ProductionStageDTO[]
  remainingStages: ProductionStageDTO[]
} {
  const done = new Set(completedStages)
  return {
    completedStages: requiredStages.filter((stage) => done.has(stage)),
    remainingStages: requiredStages.filter((stage) => !done.has(stage)),
  }
}

/** Derives the next order status after a production stage check. */
export function nextProductionOrderStatus({
  currentStatus,
  remainingAfterCheck,
}: {
  currentStatus: OrderStatusDTO
  remainingAfterCheck: readonly ProductionStageDTO[]
}): OrderStatusDTO {
  if (remainingAfterCheck.length === 0) {
    if (
      currentStatus === 'out_for_delivery' ||
      currentStatus === 'completed' ||
      currentStatus === 'voided' ||
      currentStatus === 'void_pending'
    ) {
      return currentStatus
    }
    return 'ready'
  }

  if (currentStatus === 'received' || currentStatus === 'draft') {
    return 'in_production'
  }

  return currentStatus
}

export function isActiveProductionStatus(status: OrderStatusDTO): boolean {
  return (
    status === 'received' ||
    status === 'in_production' ||
    status === 'ready' ||
    status === 'out_for_delivery'
  )
}

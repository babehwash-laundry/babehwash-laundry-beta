import { useSelector } from '@legendapp/state/react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { orderQueryKeys } from '@/hooks/api/useOrders'
import { ApiClientRequestError } from '@/services/http'
import {
  getProductionQueue,
  lookupProductionOrder,
  type ProductionLookupQueryParamsDTO,
  type ProductionQueueParamsDTO,
} from '@/services/production/get'
import {
  completeProductionStage,
  type CompleteProductionStageParamsDTO,
  type CompleteProductionStageRequestBodyDTO,
} from '@/services/production/post'
import { profileStore } from '@/stores/profile'
import { toast } from '@/stores/toast'

export const productionQueryKeys = {
  all: ['production'] as const,
  queues: () => [...productionQueryKeys.all, 'queue'] as const,
  queue: (
    organizationId: string | null,
    filters: Omit<ProductionQueueParamsDTO, 'organizationId'>,
  ) => [...productionQueryKeys.queues(), organizationId, filters] as const,
  lookups: () => [...productionQueryKeys.all, 'lookup'] as const,
  lookup: (
    organizationId: string | null,
    filters: Omit<ProductionLookupQueryParamsDTO, 'organizationId'>,
  ) => [...productionQueryKeys.lookups(), organizationId, filters] as const,
}

function mutationErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiClientRequestError) return error.message
  if (error instanceof Error && error.message) return error.message
  return fallback
}

function useActiveOrganizationId(override?: string | null) {
  const activeProfile = useSelector(profileStore.current)
  return override ?? activeProfile?.me.activeOrganizationId ?? null
}

type ListOptions<T> = Omit<T, 'organizationId'> & {
  organizationId?: string | null
  enabled?: boolean
}

/** Fetches the workshop production queue. */
export function useProductionQueue({
  organizationId: organizationIdOverride,
  enabled,
  ...filters
}: ListOptions<ProductionQueueParamsDTO> = {}) {
  const organizationId = useActiveOrganizationId(organizationIdOverride)
  return useQuery({
    queryKey: productionQueryKeys.queue(organizationId, filters),
    enabled: enabled ?? Boolean(organizationId),
    placeholderData: keepPreviousData,
    queryFn: () => getProductionQueue({ organizationId, ...filters }),
  })
}

/** Looks up a production order by QR/order number. */
export function useProductionLookup({
  organizationId: organizationIdOverride,
  enabled,
  qrOrOrderNumber,
  outletId,
}: ListOptions<ProductionLookupQueryParamsDTO> & { qrOrOrderNumber: string }) {
  const organizationId = useActiveOrganizationId(organizationIdOverride)
  return useQuery({
    queryKey: productionQueryKeys.lookup(organizationId, { qrOrOrderNumber, outletId }),
    enabled: enabled ?? Boolean(organizationId && qrOrOrderNumber.trim().length > 0),
    queryFn: () => lookupProductionOrder({ organizationId, qrOrOrderNumber, outletId }),
  })
}

/** Completes a production stage and invalidates queue/order caches. */
export function useCompleteProductionStage() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: {
      params?: CompleteProductionStageParamsDTO
      body: CompleteProductionStageRequestBodyDTO
    }) => completeProductionStage(input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: productionQueryKeys.all }),
        queryClient.invalidateQueries({ queryKey: orderQueryKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: orderQueryKeys.details() }),
        queryClient.invalidateQueries({ queryKey: orderQueryKeys.summaries() }),
      ])
      toast.success('Tahapan produksi berhasil dicatat')
    },
    onError: (error) => toast.error(mutationErrorMessage(error, 'Gagal mencatat tahapan produksi')),
  })
}

import { useSelector } from '@legendapp/state/react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { orderQueryKeys } from '@/hooks/api/useOrders'
import { ApiClientRequestError } from '@/services/http'
import {
  getDeliveryTask,
  getDeliveryTaskList,
  type DeliveryTaskDetailParamsDTO,
  type DeliveryTaskListQueryParamsDTO,
} from '@/services/deliveries/get'
import {
  updateDeliveryTask,
  type UpdateDeliveryTaskParamsDTO,
  type UpdateDeliveryTaskRequestBodyDTO,
} from '@/services/deliveries/patch'
import {
  completeDeliveryTask,
  createDeliveryTask,
  uploadDeliveryProof,
  type CompleteDeliveryRequestBodyDTO,
  type CreateDeliveryTaskParamsDTO,
  type CreateDeliveryTaskRequestBodyDTO,
  type DeliveryTaskActionParamsDTO,
  type UploadDeliveryProofRequestBodyDTO,
} from '@/services/deliveries/post'
import { profileStore } from '@/stores/profile'
import { toast } from '@/stores/toast'

export const deliveryQueryKeys = {
  all: ['deliveries'] as const,
  lists: () => [...deliveryQueryKeys.all, 'list'] as const,
  list: (
    organizationId: string | null,
    filters: Omit<DeliveryTaskListQueryParamsDTO, 'organizationId'>,
  ) => [...deliveryQueryKeys.lists(), organizationId, filters] as const,
  details: () => [...deliveryQueryKeys.all, 'detail'] as const,
  detail: (organizationId: string | null, taskId: string) =>
    [...deliveryQueryKeys.details(), organizationId, taskId] as const,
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

async function invalidateDeliveryQueries(queryClient: ReturnType<typeof useQueryClient>) {
  await queryClient.invalidateQueries({ queryKey: deliveryQueryKeys.all })
}

/** Fetches paginated courier delivery tasks. */
export function useDeliveryTaskList({
  organizationId: organizationIdOverride,
  enabled,
  ...filters
}: ListOptions<DeliveryTaskListQueryParamsDTO> = {}) {
  const organizationId = useActiveOrganizationId(organizationIdOverride)
  return useQuery({
    queryKey: deliveryQueryKeys.list(organizationId, filters),
    enabled: enabled ?? Boolean(organizationId),
    placeholderData: keepPreviousData,
    queryFn: () => getDeliveryTaskList({ organizationId, ...filters }),
  })
}

/** Fetches a single delivery task. */
export function useDeliveryTaskDetail({
  organizationId: organizationIdOverride,
  taskId,
  enabled,
}: ListOptions<DeliveryTaskDetailParamsDTO> & { taskId: string }) {
  const organizationId = useActiveOrganizationId(organizationIdOverride)
  return useQuery({
    queryKey: deliveryQueryKeys.detail(organizationId, taskId),
    enabled: enabled ?? Boolean(organizationId && taskId),
    queryFn: () => getDeliveryTask({ organizationId, taskId }),
  })
}

/** Creates a courier delivery task. */
export function useCreateDeliveryTask() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: {
      params?: CreateDeliveryTaskParamsDTO
      body: CreateDeliveryTaskRequestBodyDTO
    }) => createDeliveryTask(input),
    onSuccess: async () => {
      await invalidateDeliveryQueries(queryClient)
      toast.success('Tugas kurir berhasil dibuat')
    },
    onError: (error) => toast.error(mutationErrorMessage(error, 'Gagal membuat tugas kurir')),
  })
}

/** Updates a delivery task (non-complete status). */
export function useUpdateDeliveryTask() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: {
      params: UpdateDeliveryTaskParamsDTO
      body: UpdateDeliveryTaskRequestBodyDTO
    }) => updateDeliveryTask(input),
    onSuccess: async () => {
      await invalidateDeliveryQueries(queryClient)
      toast.success('Tugas kurir berhasil diperbarui')
    },
    onError: (error) => toast.error(mutationErrorMessage(error, 'Gagal memperbarui tugas kurir')),
  })
}

/** Completes a delivery task with optional COD. */
export function useCompleteDeliveryTask() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: {
      params: DeliveryTaskActionParamsDTO
      body: CompleteDeliveryRequestBodyDTO
    }) => completeDeliveryTask(input),
    onSuccess: async () => {
      await Promise.all([
        invalidateDeliveryQueries(queryClient),
        queryClient.invalidateQueries({ queryKey: orderQueryKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: orderQueryKeys.details() }),
        queryClient.invalidateQueries({ queryKey: orderQueryKeys.summaries() }),
      ])
      toast.success('Tugas kurir selesai')
    },
    onError: (error) => toast.error(mutationErrorMessage(error, 'Gagal menyelesaikan tugas kurir')),
  })
}

/** Uploads a delivery proof photo. */
export function useUploadDeliveryProof() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: {
      params: DeliveryTaskActionParamsDTO
      body: UploadDeliveryProofRequestBodyDTO
    }) => uploadDeliveryProof(input),
    onSuccess: async () => {
      await invalidateDeliveryQueries(queryClient)
      toast.success('Bukti serah-terima berhasil diunggah')
    },
    onError: (error) =>
      toast.error(mutationErrorMessage(error, 'Gagal mengunggah bukti serah-terima')),
  })
}

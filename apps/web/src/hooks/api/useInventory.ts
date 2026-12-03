import { useSelector } from '@legendapp/state/react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiClientRequestError } from '@/services/http'
import {
  deleteInventoryItem,
  deleteServiceInventoryUsage,
  type DeleteInventoryItemParamsDTO,
  type DeleteServiceInventoryUsageParamsDTO,
} from '@/services/inventory/delete'
import {
  getInventoryItem,
  getInventoryItemList,
  getInventoryMovementList,
  getServiceInventoryUsageList,
  type InventoryItemDetailParamsDTO,
  type InventoryItemListParamsDTO,
  type InventoryMovementListParamsDTO,
  type ServiceInventoryUsageListParamsDTO,
} from '@/services/inventory/get'
import {
  updateInventoryItem,
  type UpdateInventoryItemParamsDTO,
  type UpdateInventoryItemRequestBodyDTO,
} from '@/services/inventory/patch'
import {
  applyInventoryAdjustment,
  createInventoryItem,
  type CreateInventoryItemRequestBodyDTO,
  type CreateInventoryParamsDTO,
  type InventoryAdjustmentRequestBodyDTO,
} from '@/services/inventory/post'
import {
  upsertServiceInventoryUsage,
  type UpsertServiceInventoryUsageParamsDTO,
  type UpsertServiceInventoryUsageRequestBodyDTO,
} from '@/services/inventory/put'
import { profileStore } from '@/stores/profile'
import { toast } from '@/stores/toast'

export const inventoryQueryKeys = {
  all: ['inventory'] as const,
  items: () => [...inventoryQueryKeys.all, 'items'] as const,
  itemList: (
    organizationId: string | null,
    filters: Omit<InventoryItemListParamsDTO, 'organizationId'>,
  ) => [...inventoryQueryKeys.items(), 'list', organizationId, filters] as const,
  itemDetail: (organizationId: string | null, inventoryItemId: string) =>
    [...inventoryQueryKeys.items(), 'detail', organizationId, inventoryItemId] as const,
  usages: () => [...inventoryQueryKeys.all, 'usages'] as const,
  usageList: (
    organizationId: string | null,
    filters: Omit<ServiceInventoryUsageListParamsDTO, 'organizationId'>,
  ) => [...inventoryQueryKeys.usages(), 'list', organizationId, filters] as const,
  movements: () => [...inventoryQueryKeys.all, 'movements'] as const,
  movementList: (
    organizationId: string | null,
    filters: Omit<InventoryMovementListParamsDTO, 'organizationId'>,
  ) => [...inventoryQueryKeys.movements(), 'list', organizationId, filters] as const,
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

async function invalidateInventoryQueries(queryClient: ReturnType<typeof useQueryClient>) {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: inventoryQueryKeys.items() }),
    queryClient.invalidateQueries({ queryKey: inventoryQueryKeys.usages() }),
    queryClient.invalidateQueries({ queryKey: inventoryQueryKeys.movements() }),
  ])
}

/** Fetches paginated inventory items. */
export function useInventoryItemList({
  organizationId: organizationIdOverride,
  enabled,
  ...filters
}: ListOptions<InventoryItemListParamsDTO> = {}) {
  const organizationId = useActiveOrganizationId(organizationIdOverride)
  return useQuery({
    queryKey: inventoryQueryKeys.itemList(organizationId, filters),
    enabled: enabled ?? Boolean(organizationId),
    placeholderData: keepPreviousData,
    queryFn: () => getInventoryItemList({ organizationId, ...filters }),
  })
}

/** Fetches a single inventory item. */
export function useInventoryItemDetail({
  organizationId: organizationIdOverride,
  inventoryItemId,
  enabled,
}: ListOptions<InventoryItemDetailParamsDTO> & { inventoryItemId: string }) {
  const organizationId = useActiveOrganizationId(organizationIdOverride)
  return useQuery({
    queryKey: inventoryQueryKeys.itemDetail(organizationId, inventoryItemId),
    enabled: enabled ?? Boolean(organizationId && inventoryItemId),
    queryFn: () => getInventoryItem({ organizationId, inventoryItemId }),
  })
}

/** Fetches paginated service inventory usage recipes. */
export function useServiceInventoryUsageList({
  organizationId: organizationIdOverride,
  enabled,
  ...filters
}: ListOptions<ServiceInventoryUsageListParamsDTO> = {}) {
  const organizationId = useActiveOrganizationId(organizationIdOverride)
  return useQuery({
    queryKey: inventoryQueryKeys.usageList(organizationId, filters),
    enabled: enabled ?? Boolean(organizationId),
    placeholderData: keepPreviousData,
    queryFn: () => getServiceInventoryUsageList({ organizationId, ...filters }),
  })
}

/** Fetches paginated inventory movements. */
export function useInventoryMovementList({
  organizationId: organizationIdOverride,
  enabled,
  ...filters
}: ListOptions<InventoryMovementListParamsDTO> = {}) {
  const organizationId = useActiveOrganizationId(organizationIdOverride)
  return useQuery({
    queryKey: inventoryQueryKeys.movementList(organizationId, filters),
    enabled: enabled ?? Boolean(organizationId),
    placeholderData: keepPreviousData,
    queryFn: () => getInventoryMovementList({ organizationId, ...filters }),
  })
}

/** Creates an inventory item. */
export function useCreateInventoryItem() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: {
      params?: CreateInventoryParamsDTO
      body: CreateInventoryItemRequestBodyDTO
    }) => createInventoryItem(input),
    onSuccess: async () => {
      await invalidateInventoryQueries(queryClient)
      toast.success('Item inventori berhasil ditambahkan')
    },
    onError: (error) =>
      toast.error(mutationErrorMessage(error, 'Gagal menambahkan item inventori')),
  })
}

/** Updates an inventory item. */
export function useUpdateInventoryItem() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: {
      params: UpdateInventoryItemParamsDTO
      body: UpdateInventoryItemRequestBodyDTO
    }) => updateInventoryItem(input),
    onSuccess: async () => {
      await invalidateInventoryQueries(queryClient)
      toast.success('Item inventori berhasil diperbarui')
    },
    onError: (error) =>
      toast.error(mutationErrorMessage(error, 'Gagal memperbarui item inventori')),
  })
}

/** Deletes an inventory item. */
export function useDeleteInventoryItem() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (params: DeleteInventoryItemParamsDTO) => deleteInventoryItem(params),
    onSuccess: async () => {
      await invalidateInventoryQueries(queryClient)
      toast.success('Item inventori berhasil dihapus')
    },
    onError: (error) => toast.error(mutationErrorMessage(error, 'Gagal menghapus item inventori')),
  })
}

/** Upserts a service inventory usage recipe. */
export function useUpsertServiceInventoryUsage() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: {
      params?: UpsertServiceInventoryUsageParamsDTO
      body: UpsertServiceInventoryUsageRequestBodyDTO
    }) => upsertServiceInventoryUsage(input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: inventoryQueryKeys.usages() })
      toast.success('Resep inventori berhasil disimpan')
    },
    onError: (error) => toast.error(mutationErrorMessage(error, 'Gagal menyimpan resep inventori')),
  })
}

/** Deletes a service inventory usage recipe. */
export function useDeleteServiceInventoryUsage() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (params: DeleteServiceInventoryUsageParamsDTO) =>
      deleteServiceInventoryUsage(params),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: inventoryQueryKeys.usages() })
      toast.success('Resep inventori berhasil dihapus')
    },
    onError: (error) => toast.error(mutationErrorMessage(error, 'Gagal menghapus resep inventori')),
  })
}

/** Applies a restock or manual inventory adjustment. */
export function useApplyInventoryAdjustment() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: {
      params?: CreateInventoryParamsDTO
      body: InventoryAdjustmentRequestBodyDTO
    }) => applyInventoryAdjustment(input),
    onSuccess: async () => {
      await invalidateInventoryQueries(queryClient)
      toast.success('Penyesuaian stok berhasil')
    },
    onError: (error) => toast.error(mutationErrorMessage(error, 'Gagal menyesuaikan stok')),
  })
}

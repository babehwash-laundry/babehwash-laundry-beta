import { useSelector } from '@legendapp/state/react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiClientRequestError } from '@/services/http'
import { deleteCustomer, type DeleteCustomerParamsDTO } from '@/services/customers/delete'
import {
  getCustomer,
  getCustomerList,
  getCustomerOrderList,
  type CustomerDetailParamsDTO,
  type CustomerListParamsDTO,
  type CustomerOrderListParamsDTO,
} from '@/services/customers/get'
import {
  updateCustomer,
  type UpdateCustomerParamsDTO,
  type UpdateCustomerRequestBodyDTO,
} from '@/services/customers/patch'
import {
  createCustomer,
  type CreateCustomerParamsDTO,
  type CreateCustomerRequestBodyDTO,
} from '@/services/customers/post'
import { profileStore } from '@/stores/profile'
import { toast } from '@/stores/toast'

export const customerQueryKeys = {
  all: ['customers'] as const,
  lists: () => [...customerQueryKeys.all, 'list'] as const,
  list: (organizationId: string | null, filters: Omit<CustomerListParamsDTO, 'organizationId'>) =>
    [...customerQueryKeys.lists(), organizationId, filters] as const,
  details: () => [...customerQueryKeys.all, 'detail'] as const,
  detail: (organizationId: string | null, customerId: string) =>
    [...customerQueryKeys.details(), organizationId, customerId] as const,
  orders: (organizationId: string | null, customerId: string, filters: object) =>
    [...customerQueryKeys.all, 'orders', organizationId, customerId, filters] as const,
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

async function invalidateCustomerQueries(queryClient: ReturnType<typeof useQueryClient>) {
  await queryClient.invalidateQueries({ queryKey: customerQueryKeys.all })
}

/** Fetches a paginated customer directory. */
export function useCustomerList({
  organizationId: organizationIdOverride,
  enabled,
  ...filters
}: ListOptions<CustomerListParamsDTO> = {}) {
  const organizationId = useActiveOrganizationId(organizationIdOverride)
  return useQuery({
    queryKey: customerQueryKeys.list(organizationId, filters),
    enabled: enabled ?? Boolean(organizationId),
    placeholderData: keepPreviousData,
    queryFn: () => getCustomerList({ organizationId, ...filters }),
  })
}

/** Fetches a single customer. */
export function useCustomerDetail({
  organizationId: organizationIdOverride,
  customerId,
  enabled,
}: ListOptions<CustomerDetailParamsDTO> & { customerId: string }) {
  const organizationId = useActiveOrganizationId(organizationIdOverride)
  return useQuery({
    queryKey: customerQueryKeys.detail(organizationId, customerId),
    enabled: enabled ?? Boolean(organizationId && customerId),
    queryFn: () => getCustomer({ organizationId, customerId }),
  })
}

/** Fetches paginated orders for a customer. */
export function useCustomerOrderList({
  organizationId: organizationIdOverride,
  customerId,
  enabled,
  ...filters
}: ListOptions<CustomerOrderListParamsDTO> & { customerId: string }) {
  const organizationId = useActiveOrganizationId(organizationIdOverride)
  return useQuery({
    queryKey: customerQueryKeys.orders(organizationId, customerId, filters),
    enabled: enabled ?? Boolean(organizationId && customerId),
    placeholderData: keepPreviousData,
    queryFn: () => getCustomerOrderList({ organizationId, customerId, ...filters }),
  })
}

/** Creates a customer. */
export function useCreateCustomer() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { params?: CreateCustomerParamsDTO; body: CreateCustomerRequestBodyDTO }) =>
      createCustomer(input),
    onSuccess: async () => {
      await invalidateCustomerQueries(queryClient)
      toast.success('Pelanggan berhasil ditambahkan')
    },
    onError: (error) => toast.error(mutationErrorMessage(error, 'Gagal menambahkan pelanggan')),
  })
}

/** Updates a customer. */
export function useUpdateCustomer() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { params: UpdateCustomerParamsDTO; body: UpdateCustomerRequestBodyDTO }) =>
      updateCustomer(input),
    onSuccess: async () => {
      await invalidateCustomerQueries(queryClient)
      toast.success('Pelanggan berhasil diperbarui')
    },
    onError: (error) => toast.error(mutationErrorMessage(error, 'Gagal memperbarui pelanggan')),
  })
}

/** Deletes a customer. */
export function useDeleteCustomer() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (params: DeleteCustomerParamsDTO) => deleteCustomer(params),
    onSuccess: async () => {
      await invalidateCustomerQueries(queryClient)
      toast.success('Pelanggan berhasil dihapus')
    },
    onError: (error) => toast.error(mutationErrorMessage(error, 'Gagal menghapus pelanggan')),
  })
}

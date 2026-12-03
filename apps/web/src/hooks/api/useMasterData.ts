import { useSelector } from '@legendapp/state/react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiClientRequestError } from '@/services/http'
import {
  deleteItemCatalog,
  deletePaymentMethod,
  deletePerfume,
  deleteService,
  deleteVoucher,
  type DeleteItemCatalogParamsDTO,
  type DeletePaymentMethodParamsDTO,
  type DeletePerfumeParamsDTO,
  type DeleteServiceParamsDTO,
  type DeleteVoucherParamsDTO,
} from '@/services/master/delete'
import {
  getItemCatalog,
  getItemCatalogList,
  getPaymentMethod,
  getPaymentMethodList,
  getPerfume,
  getPerfumeList,
  getService,
  getServiceList,
  getVoucher,
  getVoucherList,
  type ItemCatalogDetailParamsDTO,
  type ItemCatalogListParamsDTO,
  type PaymentMethodDetailParamsDTO,
  type PaymentMethodListParamsDTO,
  type PerfumeDetailParamsDTO,
  type PerfumeListParamsDTO,
  type ServiceDetailParamsDTO,
  type ServiceListParamsDTO,
  type VoucherDetailParamsDTO,
  type VoucherListParamsDTO,
} from '@/services/master/get'
import {
  updateItemCatalog,
  updatePaymentMethod,
  updatePerfume,
  updateService,
  updateVoucher,
  type UpdateItemCatalogParamsDTO,
  type UpdateItemCatalogRequestBodyDTO,
  type UpdatePaymentMethodParamsDTO,
  type UpdatePaymentMethodRequestBodyDTO,
  type UpdatePerfumeParamsDTO,
  type UpdatePerfumeRequestBodyDTO,
  type UpdateServiceParamsDTO,
  type UpdateServiceRequestBodyDTO,
  type UpdateVoucherParamsDTO,
  type UpdateVoucherRequestBodyDTO,
} from '@/services/master/patch'
import {
  createItemCatalog,
  createPaymentMethod,
  createPerfume,
  createService,
  createVoucher,
  type CreateItemCatalogRequestBodyDTO,
  type CreateMasterParamsDTO,
  type CreatePaymentMethodRequestBodyDTO,
  type CreatePerfumeRequestBodyDTO,
  type CreateServiceRequestBodyDTO,
  type CreateVoucherRequestBodyDTO,
} from '@/services/master/post'
import { profileStore } from '@/stores/profile'
import { toast } from '@/stores/toast'

export const masterQueryKeys = {
  all: ['master'] as const,
  services: () => [...masterQueryKeys.all, 'services'] as const,
  serviceList: (
    organizationId: string | null,
    filters: Omit<ServiceListParamsDTO, 'organizationId'>,
  ) => [...masterQueryKeys.services(), 'list', organizationId, filters] as const,
  serviceDetail: (organizationId: string | null, serviceId: string) =>
    [...masterQueryKeys.services(), 'detail', organizationId, serviceId] as const,
  perfumes: () => [...masterQueryKeys.all, 'perfumes'] as const,
  perfumeList: (
    organizationId: string | null,
    filters: Omit<PerfumeListParamsDTO, 'organizationId'>,
  ) => [...masterQueryKeys.perfumes(), 'list', organizationId, filters] as const,
  perfumeDetail: (organizationId: string | null, perfumeId: string) =>
    [...masterQueryKeys.perfumes(), 'detail', organizationId, perfumeId] as const,
  itemCatalog: () => [...masterQueryKeys.all, 'item-catalog'] as const,
  itemCatalogList: (
    organizationId: string | null,
    filters: Omit<ItemCatalogListParamsDTO, 'organizationId'>,
  ) => [...masterQueryKeys.itemCatalog(), 'list', organizationId, filters] as const,
  itemCatalogDetail: (organizationId: string | null, itemCatalogId: string) =>
    [...masterQueryKeys.itemCatalog(), 'detail', organizationId, itemCatalogId] as const,
  paymentMethods: () => [...masterQueryKeys.all, 'payment-methods'] as const,
  paymentMethodList: (
    organizationId: string | null,
    filters: Omit<PaymentMethodListParamsDTO, 'organizationId'>,
  ) => [...masterQueryKeys.paymentMethods(), 'list', organizationId, filters] as const,
  paymentMethodDetail: (organizationId: string | null, paymentMethodId: string) =>
    [...masterQueryKeys.paymentMethods(), 'detail', organizationId, paymentMethodId] as const,
  vouchers: () => [...masterQueryKeys.all, 'vouchers'] as const,
  voucherList: (
    organizationId: string | null,
    filters: Omit<VoucherListParamsDTO, 'organizationId'>,
  ) => [...masterQueryKeys.vouchers(), 'list', organizationId, filters] as const,
  voucherDetail: (organizationId: string | null, voucherId: string) =>
    [...masterQueryKeys.vouchers(), 'detail', organizationId, voucherId] as const,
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

/** Fetches paginated services. */
export function useServiceList({
  organizationId: organizationIdOverride,
  enabled,
  ...filters
}: ListOptions<ServiceListParamsDTO> = {}) {
  const organizationId = useActiveOrganizationId(organizationIdOverride)
  return useQuery({
    queryKey: masterQueryKeys.serviceList(organizationId, filters),
    enabled: enabled ?? Boolean(organizationId),
    placeholderData: keepPreviousData,
    queryFn: () => getServiceList({ organizationId, ...filters }),
  })
}

/** Fetches a single service. */
export function useServiceDetail({
  organizationId: organizationIdOverride,
  serviceId,
  enabled,
}: ListOptions<ServiceDetailParamsDTO> & { serviceId: string }) {
  const organizationId = useActiveOrganizationId(organizationIdOverride)
  return useQuery({
    queryKey: masterQueryKeys.serviceDetail(organizationId, serviceId),
    enabled: enabled ?? Boolean(organizationId && serviceId),
    queryFn: () => getService({ organizationId, serviceId }),
  })
}

/** Fetches paginated perfumes. */
export function usePerfumeList({
  organizationId: organizationIdOverride,
  enabled,
  ...filters
}: ListOptions<PerfumeListParamsDTO> = {}) {
  const organizationId = useActiveOrganizationId(organizationIdOverride)
  return useQuery({
    queryKey: masterQueryKeys.perfumeList(organizationId, filters),
    enabled: enabled ?? Boolean(organizationId),
    placeholderData: keepPreviousData,
    queryFn: () => getPerfumeList({ organizationId, ...filters }),
  })
}

/** Fetches a single perfume. */
export function usePerfumeDetail({
  organizationId: organizationIdOverride,
  perfumeId,
  enabled,
}: ListOptions<PerfumeDetailParamsDTO> & { perfumeId: string }) {
  const organizationId = useActiveOrganizationId(organizationIdOverride)
  return useQuery({
    queryKey: masterQueryKeys.perfumeDetail(organizationId, perfumeId),
    enabled: enabled ?? Boolean(organizationId && perfumeId),
    queryFn: () => getPerfume({ organizationId, perfumeId }),
  })
}

/** Fetches paginated item catalog entries. */
export function useItemCatalogList({
  organizationId: organizationIdOverride,
  enabled,
  ...filters
}: ListOptions<ItemCatalogListParamsDTO> = {}) {
  const organizationId = useActiveOrganizationId(organizationIdOverride)
  return useQuery({
    queryKey: masterQueryKeys.itemCatalogList(organizationId, filters),
    enabled: enabled ?? Boolean(organizationId),
    placeholderData: keepPreviousData,
    queryFn: () => getItemCatalogList({ organizationId, ...filters }),
  })
}

/** Fetches a single item catalog entry. */
export function useItemCatalogDetail({
  organizationId: organizationIdOverride,
  itemCatalogId,
  enabled,
}: ListOptions<ItemCatalogDetailParamsDTO> & { itemCatalogId: string }) {
  const organizationId = useActiveOrganizationId(organizationIdOverride)
  return useQuery({
    queryKey: masterQueryKeys.itemCatalogDetail(organizationId, itemCatalogId),
    enabled: enabled ?? Boolean(organizationId && itemCatalogId),
    queryFn: () => getItemCatalog({ organizationId, itemCatalogId }),
  })
}

/** Fetches paginated payment methods. */
export function usePaymentMethodList({
  organizationId: organizationIdOverride,
  enabled,
  ...filters
}: ListOptions<PaymentMethodListParamsDTO> = {}) {
  const organizationId = useActiveOrganizationId(organizationIdOverride)
  return useQuery({
    queryKey: masterQueryKeys.paymentMethodList(organizationId, filters),
    enabled: enabled ?? Boolean(organizationId),
    placeholderData: keepPreviousData,
    queryFn: () => getPaymentMethodList({ organizationId, ...filters }),
  })
}

/** Fetches a single payment method. */
export function usePaymentMethodDetail({
  organizationId: organizationIdOverride,
  paymentMethodId,
  enabled,
}: ListOptions<PaymentMethodDetailParamsDTO> & { paymentMethodId: string }) {
  const organizationId = useActiveOrganizationId(organizationIdOverride)
  return useQuery({
    queryKey: masterQueryKeys.paymentMethodDetail(organizationId, paymentMethodId),
    enabled: enabled ?? Boolean(organizationId && paymentMethodId),
    queryFn: () => getPaymentMethod({ organizationId, paymentMethodId }),
  })
}

/** Fetches paginated vouchers. */
export function useVoucherList({
  organizationId: organizationIdOverride,
  enabled,
  ...filters
}: ListOptions<VoucherListParamsDTO> = {}) {
  const organizationId = useActiveOrganizationId(organizationIdOverride)
  return useQuery({
    queryKey: masterQueryKeys.voucherList(organizationId, filters),
    enabled: enabled ?? Boolean(organizationId),
    placeholderData: keepPreviousData,
    queryFn: () => getVoucherList({ organizationId, ...filters }),
  })
}

/** Fetches a single voucher. */
export function useVoucherDetail({
  organizationId: organizationIdOverride,
  voucherId,
  enabled,
}: ListOptions<VoucherDetailParamsDTO> & { voucherId: string }) {
  const organizationId = useActiveOrganizationId(organizationIdOverride)
  return useQuery({
    queryKey: masterQueryKeys.voucherDetail(organizationId, voucherId),
    enabled: enabled ?? Boolean(organizationId && voucherId),
    queryFn: () => getVoucher({ organizationId, voucherId }),
  })
}

function createMasterMutationHelpers(queryClient: ReturnType<typeof useQueryClient>) {
  return {
    invalidateServices: () =>
      queryClient.invalidateQueries({ queryKey: masterQueryKeys.services() }),
    invalidatePerfumes: () =>
      queryClient.invalidateQueries({ queryKey: masterQueryKeys.perfumes() }),
    invalidateItemCatalog: () =>
      queryClient.invalidateQueries({ queryKey: masterQueryKeys.itemCatalog() }),
    invalidatePaymentMethods: () =>
      queryClient.invalidateQueries({ queryKey: masterQueryKeys.paymentMethods() }),
    invalidateVouchers: () =>
      queryClient.invalidateQueries({ queryKey: masterQueryKeys.vouchers() }),
  }
}

/** Creates a service. */
export function useCreateService() {
  const queryClient = useQueryClient()
  const helpers = createMasterMutationHelpers(queryClient)
  return useMutation({
    mutationFn: (input: { params?: CreateMasterParamsDTO; body: CreateServiceRequestBodyDTO }) =>
      createService(input),
    onSuccess: async () => {
      await helpers.invalidateServices()
      toast.success('Layanan berhasil ditambahkan')
    },
    onError: (error) => toast.error(mutationErrorMessage(error, 'Gagal menambahkan layanan')),
  })
}

/** Updates a service. */
export function useUpdateService() {
  const queryClient = useQueryClient()
  const helpers = createMasterMutationHelpers(queryClient)
  return useMutation({
    mutationFn: (input: { params: UpdateServiceParamsDTO; body: UpdateServiceRequestBodyDTO }) =>
      updateService(input),
    onSuccess: async () => {
      await helpers.invalidateServices()
      toast.success('Layanan berhasil diperbarui')
    },
    onError: (error) => toast.error(mutationErrorMessage(error, 'Gagal memperbarui layanan')),
  })
}

/** Deletes a service. */
export function useDeleteService() {
  const queryClient = useQueryClient()
  const helpers = createMasterMutationHelpers(queryClient)
  return useMutation({
    mutationFn: (params: DeleteServiceParamsDTO) => deleteService(params),
    onSuccess: async () => {
      await helpers.invalidateServices()
      toast.success('Layanan berhasil dihapus')
    },
    onError: (error) => toast.error(mutationErrorMessage(error, 'Gagal menghapus layanan')),
  })
}

/** Creates a perfume. */
export function useCreatePerfume() {
  const queryClient = useQueryClient()
  const helpers = createMasterMutationHelpers(queryClient)
  return useMutation({
    mutationFn: (input: { params?: CreateMasterParamsDTO; body: CreatePerfumeRequestBodyDTO }) =>
      createPerfume(input),
    onSuccess: async () => {
      await helpers.invalidatePerfumes()
      toast.success('Parfum berhasil ditambahkan')
    },
    onError: (error) => toast.error(mutationErrorMessage(error, 'Gagal menambahkan parfum')),
  })
}

/** Updates a perfume. */
export function useUpdatePerfume() {
  const queryClient = useQueryClient()
  const helpers = createMasterMutationHelpers(queryClient)
  return useMutation({
    mutationFn: (input: { params: UpdatePerfumeParamsDTO; body: UpdatePerfumeRequestBodyDTO }) =>
      updatePerfume(input),
    onSuccess: async () => {
      await helpers.invalidatePerfumes()
      toast.success('Parfum berhasil diperbarui')
    },
    onError: (error) => toast.error(mutationErrorMessage(error, 'Gagal memperbarui parfum')),
  })
}

/** Deletes a perfume. */
export function useDeletePerfume() {
  const queryClient = useQueryClient()
  const helpers = createMasterMutationHelpers(queryClient)
  return useMutation({
    mutationFn: (params: DeletePerfumeParamsDTO) => deletePerfume(params),
    onSuccess: async () => {
      await helpers.invalidatePerfumes()
      toast.success('Parfum berhasil dihapus')
    },
    onError: (error) => toast.error(mutationErrorMessage(error, 'Gagal menghapus parfum')),
  })
}

/** Creates an item catalog entry. */
export function useCreateItemCatalog() {
  const queryClient = useQueryClient()
  const helpers = createMasterMutationHelpers(queryClient)
  return useMutation({
    mutationFn: (input: {
      params?: CreateMasterParamsDTO
      body: CreateItemCatalogRequestBodyDTO
    }) => createItemCatalog(input),
    onSuccess: async () => {
      await helpers.invalidateItemCatalog()
      toast.success('Item katalog berhasil ditambahkan')
    },
    onError: (error) => toast.error(mutationErrorMessage(error, 'Gagal menambahkan item katalog')),
  })
}

/** Updates an item catalog entry. */
export function useUpdateItemCatalog() {
  const queryClient = useQueryClient()
  const helpers = createMasterMutationHelpers(queryClient)
  return useMutation({
    mutationFn: (input: {
      params: UpdateItemCatalogParamsDTO
      body: UpdateItemCatalogRequestBodyDTO
    }) => updateItemCatalog(input),
    onSuccess: async () => {
      await helpers.invalidateItemCatalog()
      toast.success('Item katalog berhasil diperbarui')
    },
    onError: (error) => toast.error(mutationErrorMessage(error, 'Gagal memperbarui item katalog')),
  })
}

/** Deletes an item catalog entry. */
export function useDeleteItemCatalog() {
  const queryClient = useQueryClient()
  const helpers = createMasterMutationHelpers(queryClient)
  return useMutation({
    mutationFn: (params: DeleteItemCatalogParamsDTO) => deleteItemCatalog(params),
    onSuccess: async () => {
      await helpers.invalidateItemCatalog()
      toast.success('Item katalog berhasil dihapus')
    },
    onError: (error) => toast.error(mutationErrorMessage(error, 'Gagal menghapus item katalog')),
  })
}

/** Creates a payment method. */
export function useCreatePaymentMethod() {
  const queryClient = useQueryClient()
  const helpers = createMasterMutationHelpers(queryClient)
  return useMutation({
    mutationFn: (input: {
      params?: CreateMasterParamsDTO
      body: CreatePaymentMethodRequestBodyDTO
    }) => createPaymentMethod(input),
    onSuccess: async () => {
      await helpers.invalidatePaymentMethods()
      toast.success('Metode pembayaran berhasil ditambahkan')
    },
    onError: (error) =>
      toast.error(mutationErrorMessage(error, 'Gagal menambahkan metode pembayaran')),
  })
}

/** Updates a payment method. */
export function useUpdatePaymentMethod() {
  const queryClient = useQueryClient()
  const helpers = createMasterMutationHelpers(queryClient)
  return useMutation({
    mutationFn: (input: {
      params: UpdatePaymentMethodParamsDTO
      body: UpdatePaymentMethodRequestBodyDTO
    }) => updatePaymentMethod(input),
    onSuccess: async () => {
      await helpers.invalidatePaymentMethods()
      toast.success('Metode pembayaran berhasil diperbarui')
    },
    onError: (error) =>
      toast.error(mutationErrorMessage(error, 'Gagal memperbarui metode pembayaran')),
  })
}

/** Deletes a payment method. */
export function useDeletePaymentMethod() {
  const queryClient = useQueryClient()
  const helpers = createMasterMutationHelpers(queryClient)
  return useMutation({
    mutationFn: (params: DeletePaymentMethodParamsDTO) => deletePaymentMethod(params),
    onSuccess: async () => {
      await helpers.invalidatePaymentMethods()
      toast.success('Metode pembayaran berhasil dihapus')
    },
    onError: (error) =>
      toast.error(mutationErrorMessage(error, 'Gagal menghapus metode pembayaran')),
  })
}

/** Creates a voucher. */
export function useCreateVoucher() {
  const queryClient = useQueryClient()
  const helpers = createMasterMutationHelpers(queryClient)
  return useMutation({
    mutationFn: (input: { params?: CreateMasterParamsDTO; body: CreateVoucherRequestBodyDTO }) =>
      createVoucher(input),
    onSuccess: async () => {
      await helpers.invalidateVouchers()
      toast.success('Voucher berhasil ditambahkan')
    },
    onError: (error) => toast.error(mutationErrorMessage(error, 'Gagal menambahkan voucher')),
  })
}

/** Updates a voucher. */
export function useUpdateVoucher() {
  const queryClient = useQueryClient()
  const helpers = createMasterMutationHelpers(queryClient)
  return useMutation({
    mutationFn: (input: { params: UpdateVoucherParamsDTO; body: UpdateVoucherRequestBodyDTO }) =>
      updateVoucher(input),
    onSuccess: async () => {
      await helpers.invalidateVouchers()
      toast.success('Voucher berhasil diperbarui')
    },
    onError: (error) => toast.error(mutationErrorMessage(error, 'Gagal memperbarui voucher')),
  })
}

/** Deletes a voucher. */
export function useDeleteVoucher() {
  const queryClient = useQueryClient()
  const helpers = createMasterMutationHelpers(queryClient)
  return useMutation({
    mutationFn: (params: DeleteVoucherParamsDTO) => deleteVoucher(params),
    onSuccess: async () => {
      await helpers.invalidateVouchers()
      toast.success('Voucher berhasil dihapus')
    },
    onError: (error) => toast.error(mutationErrorMessage(error, 'Gagal menghapus voucher')),
  })
}

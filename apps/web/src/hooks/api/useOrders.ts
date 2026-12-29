import { useSelector } from '@legendapp/state/react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiClientRequestError } from '@/services/http'
import {
  getOrder,
  getOrderList,
  getOrderSummary,
  getPublicReceipt,
  type OrderDetailParamsDTO,
  type OrderListQueryParamsDTO,
  type OrderSummaryParamsDTO,
  type PublicReceiptParamsDTO,
} from '@/services/orders/get'
import {
  addOrderPayment,
  approveOrderVoid,
  createOrder,
  rejectOrderVoid,
  requestOrderVoid,
  uploadOrderItemPhoto,
  type AddOrderPaymentRequestBodyDTO,
  type CreateOrderParamsDTO,
  type CreateOrderRequestBodyDTO,
  type OrderActionParamsDTO,
  type RequestVoidRequestBodyDTO,
  type UploadOrderItemPhotoParamsDTO,
  type UploadOrderItemPhotoRequestBodyDTO,
} from '@/services/orders/post'
import { inventoryQueryKeys } from '@/hooks/api/useInventory'
import { profileStore } from '@/stores/profile'
import { toast } from '@/stores/toast'

export const orderQueryKeys = {
  all: ['orders'] as const,
  lists: () => [...orderQueryKeys.all, 'list'] as const,
  list: (organizationId: string | null, filters: Omit<OrderListQueryParamsDTO, 'organizationId'>) =>
    [...orderQueryKeys.lists(), organizationId, filters] as const,
  details: () => [...orderQueryKeys.all, 'detail'] as const,
  detail: (organizationId: string | null, orderId: string) =>
    [...orderQueryKeys.details(), organizationId, orderId] as const,
  summaries: () => [...orderQueryKeys.all, 'summary'] as const,
  summary: (
    organizationId: string | null,
    filters: Omit<OrderSummaryParamsDTO, 'organizationId'>,
  ) => [...orderQueryKeys.summaries(), organizationId, filters] as const,
  publicReceipt: (token: string) => [...orderQueryKeys.all, 'public-receipt', token] as const,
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

async function invalidateOrderQueries(queryClient: ReturnType<typeof useQueryClient>) {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: orderQueryKeys.lists() }),
    queryClient.invalidateQueries({ queryKey: orderQueryKeys.details() }),
    queryClient.invalidateQueries({ queryKey: orderQueryKeys.summaries() }),
  ])
}

/** Fetches paginated POS orders. */
export function useOrderList({
  organizationId: organizationIdOverride,
  enabled,
  ...filters
}: ListOptions<OrderListQueryParamsDTO> = {}) {
  const organizationId = useActiveOrganizationId(organizationIdOverride)
  return useQuery({
    queryKey: orderQueryKeys.list(organizationId, filters),
    enabled: enabled ?? Boolean(organizationId),
    placeholderData: keepPreviousData,
    queryFn: () => getOrderList({ organizationId, ...filters }),
  })
}

/** Fetches a single order detail. */
export function useOrderDetail({
  organizationId: organizationIdOverride,
  orderId,
  enabled,
}: ListOptions<OrderDetailParamsDTO> & { orderId: string }) {
  const organizationId = useActiveOrganizationId(organizationIdOverride)
  return useQuery({
    queryKey: orderQueryKeys.detail(organizationId, orderId),
    enabled: enabled ?? Boolean(organizationId && orderId),
    queryFn: () => getOrder({ organizationId, orderId }),
  })
}

/** Fetches order KPI summary. */
export function useOrderSummary({
  organizationId: organizationIdOverride,
  enabled,
  ...filters
}: ListOptions<OrderSummaryParamsDTO> = {}) {
  const organizationId = useActiveOrganizationId(organizationIdOverride)
  return useQuery({
    queryKey: orderQueryKeys.summary(organizationId, filters),
    enabled: enabled ?? Boolean(organizationId),
    queryFn: () => getOrderSummary({ organizationId, ...filters }),
  })
}

/** Fetches a public digital receipt by token. */
export function usePublicReceipt({
  token,
  enabled,
}: PublicReceiptParamsDTO & { enabled?: boolean }) {
  return useQuery({
    queryKey: orderQueryKeys.publicReceipt(token),
    enabled: enabled ?? Boolean(token && token.length >= 8),
    queryFn: () => getPublicReceipt({ token }),
    retry: (failureCount, error) =>
      !(error instanceof ApiClientRequestError && error.status >= 400 && error.status < 500) &&
      failureCount < 2,
  })
}

/** Creates a POS order and invalidates list/summary (+ inventory) queries. */
export function useCreateOrder() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { params?: CreateOrderParamsDTO; body: CreateOrderRequestBodyDTO }) =>
      createOrder(input),
    onSuccess: async () => {
      await Promise.all([
        invalidateOrderQueries(queryClient),
        queryClient.invalidateQueries({ queryKey: inventoryQueryKeys.all }),
      ])
      toast.success('Order berhasil dibuat')
    },
    onError: (error) => toast.error(mutationErrorMessage(error, 'Gagal membuat order')),
  })
}

/** Adds a payment to an order. */
export function useAddOrderPayment() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { params: OrderActionParamsDTO; body: AddOrderPaymentRequestBodyDTO }) =>
      addOrderPayment(input),
    onSuccess: async () => {
      await invalidateOrderQueries(queryClient)
      toast.success('Pembayaran berhasil dicatat')
    },
    onError: (error) => toast.error(mutationErrorMessage(error, 'Gagal mencatat pembayaran')),
  })
}

/** Uploads an order item proof photo. */
export function useUploadOrderItemPhoto() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: {
      params: UploadOrderItemPhotoParamsDTO
      body: UploadOrderItemPhotoRequestBodyDTO
    }) => uploadOrderItemPhoto(input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: orderQueryKeys.details() })
      toast.success('Foto item berhasil diunggah')
    },
    onError: (error) => toast.error(mutationErrorMessage(error, 'Gagal mengunggah foto item')),
  })
}

/** Requests void approval for an order. */
export function useRequestOrderVoid() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { params: OrderActionParamsDTO; body: RequestVoidRequestBodyDTO }) =>
      requestOrderVoid(input),
    onSuccess: async () => {
      await invalidateOrderQueries(queryClient)
      toast.success('Pengajuan void terkirim')
    },
    onError: (error) => toast.error(mutationErrorMessage(error, 'Gagal mengajukan void')),
  })
}

/** Approves a pending void request. */
export function useApproveOrderVoid() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (params: OrderActionParamsDTO) => approveOrderVoid(params),
    onSuccess: async () => {
      await Promise.all([
        invalidateOrderQueries(queryClient),
        queryClient.invalidateQueries({ queryKey: inventoryQueryKeys.all }),
      ])
      toast.success('Void order disetujui')
    },
    onError: (error) => toast.error(mutationErrorMessage(error, 'Gagal menyetujui void')),
  })
}

/** Rejects a pending void request. */
export function useRejectOrderVoid() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (params: OrderActionParamsDTO) => rejectOrderVoid(params),
    onSuccess: async () => {
      await invalidateOrderQueries(queryClient)
      toast.success('Void order ditolak')
    },
    onError: (error) => toast.error(mutationErrorMessage(error, 'Gagal menolak void')),
  })
}

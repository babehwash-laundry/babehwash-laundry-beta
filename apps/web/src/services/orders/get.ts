import {
  OrderDetailDTOSchema,
  OrderKpiSummaryDTOSchema,
  OrderStatusDTOSchema,
  OrderSummaryDTOSchema,
  PaymentStatusDTOSchema,
  PublicReceiptDTOSchema,
  paginatedResponseSchema,
} from '@babehwash-laundry-beta/shared/contracts'
import { z } from 'zod/v4-mini'
import { getClientApiBaseUrl } from '@/services/http'
import { apiCall, resolveOrganizationEndpoint } from '@/services/http'

function buildOrderListQuery(params: {
  page?: number
  pageSize?: number
  search?: string
  outletId?: string
  status?: string
  paymentStatus?: string
  customerId?: string
}): string {
  const searchParams = new URLSearchParams()
  if (params.page !== undefined) searchParams.set('page', String(params.page))
  if (params.pageSize !== undefined) searchParams.set('pageSize', String(params.pageSize))
  if (params.search) searchParams.set('search', params.search)
  if (params.outletId) searchParams.set('outletId', params.outletId)
  if (params.status) searchParams.set('status', params.status)
  if (params.paymentStatus) searchParams.set('paymentStatus', params.paymentStatus)
  if (params.customerId) searchParams.set('customerId', params.customerId)
  const qs = searchParams.toString()
  return qs ? `?${qs}` : ''
}

export const OrderListQueryParamsDTOSchema = z.object({
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
  page: z.optional(z.number().check(z.int(), z.minimum(1))),
  pageSize: z.optional(z.number().check(z.int(), z.minimum(1), z.maximum(100))),
  search: z.optional(z.string().check(z.trim(), z.maxLength(120))),
  outletId: z.optional(z.uuid()),
  status: z.optional(OrderStatusDTOSchema),
  paymentStatus: z.optional(PaymentStatusDTOSchema),
  customerId: z.optional(z.uuid()),
})
export type OrderListQueryParamsDTO = z.infer<typeof OrderListQueryParamsDTOSchema>
export const OrderListResponseDTOSchema = paginatedResponseSchema(OrderSummaryDTOSchema)
export type OrderListResponseDTO = z.infer<typeof OrderListResponseDTOSchema>

export const OrderDetailParamsDTOSchema = z.object({
  orderId: z.uuid(),
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
})
export type OrderDetailParamsDTO = z.infer<typeof OrderDetailParamsDTOSchema>
export { OrderDetailDTOSchema }
export type OrderDetailDTO = z.infer<typeof OrderDetailDTOSchema>

export const OrderSummaryParamsDTOSchema = z.object({
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
  outletId: z.optional(z.uuid()),
})
export type OrderSummaryParamsDTO = z.infer<typeof OrderSummaryParamsDTOSchema>
export const OrderSummaryResponseDTOSchema = OrderKpiSummaryDTOSchema
export type OrderSummaryResponseDTO = z.infer<typeof OrderSummaryResponseDTOSchema>

export const PublicReceiptParamsDTOSchema = z.object({
  token: z.string().check(z.trim(), z.minLength(8)),
})
export type PublicReceiptParamsDTO = z.infer<typeof PublicReceiptParamsDTOSchema>
export { PublicReceiptDTOSchema }
export type PublicReceiptDTO = z.infer<typeof PublicReceiptDTOSchema>

/** Fetches paginated POS orders. */
export async function getOrderList(
  params: OrderListQueryParamsDTO = {},
): Promise<OrderListResponseDTO> {
  const { organizationId, ...filters } = params
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/orders${buildOrderListQuery(filters)}`,
      organizationId,
    }),
    schema: OrderListResponseDTOSchema,
    init: { method: 'GET' },
  })
}

/** Fetches a single order detail by ID. */
export async function getOrder(params: OrderDetailParamsDTO): Promise<OrderDetailDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/orders/${params.orderId}`,
      organizationId: params.organizationId,
    }),
    schema: OrderDetailDTOSchema,
    init: { method: 'GET' },
  })
}

/** Fetches order KPI summary for dashboard cards. */
export async function getOrderSummary(
  params: OrderSummaryParamsDTO = {},
): Promise<OrderSummaryResponseDTO> {
  const searchParams = new URLSearchParams()
  if (params.outletId) searchParams.set('outletId', params.outletId)
  const qs = searchParams.toString()
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/orders/summary${qs ? `?${qs}` : ''}`,
      organizationId: params.organizationId,
    }),
    schema: OrderSummaryResponseDTOSchema,
    init: { method: 'GET' },
  })
}

/** Fetches a public digital receipt by token (no auth). */
export async function getPublicReceipt(params: PublicReceiptParamsDTO): Promise<PublicReceiptDTO> {
  return await apiCall({
    url: `${getClientApiBaseUrl()}/public/receipts/${encodeURIComponent(params.token)}`,
    schema: PublicReceiptDTOSchema,
    init: { method: 'GET' },
  })
}

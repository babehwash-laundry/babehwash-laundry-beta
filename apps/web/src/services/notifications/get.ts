import { NotificationStatusDTOSchema } from '@babehwash-laundry-beta/shared/contracts'
import { z } from 'zod/v4-mini'
import { apiCall, resolveOrganizationEndpoint } from '@/services/http'

export const NotificationLogDTOSchema = z.object({
  id: z.uuid(),
  organizationId: z.uuid(),
  orderId: z.nullable(z.uuid()),
  channel: z.string(),
  destination: z.string(),
  payload: z.nullable(z.unknown()),
  status: NotificationStatusDTOSchema,
  providerResponse: z.nullable(z.unknown()),
  createdBy: z.nullable(z.uuid()),
  createdAt: z.string(),
})
export type NotificationLogDTO = z.infer<typeof NotificationLogDTOSchema>

export const OrderNotificationListParamsDTOSchema = z.object({
  orderId: z.uuid(),
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
})
export type OrderNotificationListParamsDTO = z.infer<typeof OrderNotificationListParamsDTOSchema>

export const OrderNotificationListResponseDTOSchema = z.object({
  items: z.array(NotificationLogDTOSchema),
})
export type OrderNotificationListResponseDTO = z.infer<
  typeof OrderNotificationListResponseDTOSchema
>

/** Fetches WhatsApp notification attempts for an order. */
export async function getOrderNotificationList(
  params: OrderNotificationListParamsDTO,
): Promise<OrderNotificationListResponseDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/orders/${params.orderId}/notifications`,
      organizationId: params.organizationId,
    }),
    schema: OrderNotificationListResponseDTOSchema,
    init: { method: 'GET' },
  })
}

import { useSelector } from '@legendapp/state/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiClientRequestError } from '@/services/http'
import {
  getOrderNotificationList,
  type OrderNotificationListParamsDTO,
} from '@/services/notifications/get'
import {
  sendOrderWhatsApp,
  type SendOrderWhatsAppParamsDTO,
  type SendOrderWhatsAppRequestBodyDTO,
} from '@/services/notifications/post'
import { profileStore } from '@/stores/profile'
import { toast } from '@/stores/toast'

export const notificationQueryKeys = {
  all: ['notifications'] as const,
  orderLists: () => [...notificationQueryKeys.all, 'order'] as const,
  orderList: (organizationId: string | null, orderId: string) =>
    [...notificationQueryKeys.orderLists(), organizationId, orderId] as const,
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

/** Fetches WhatsApp notification logs for an order. */
export function useOrderNotificationList({
  organizationId: organizationIdOverride,
  orderId,
  enabled,
}: Omit<OrderNotificationListParamsDTO, 'organizationId'> & {
  organizationId?: string | null
  enabled?: boolean
}) {
  const organizationId = useActiveOrganizationId(organizationIdOverride)
  return useQuery({
    queryKey: notificationQueryKeys.orderList(organizationId, orderId),
    enabled: enabled ?? Boolean(organizationId && orderId),
    queryFn: async () => {
      const { items } = await getOrderNotificationList({ organizationId, orderId })
      return items
    },
  })
}

/** Sends a WhatsApp receipt for an order and refreshes notification logs. */
export function useSendOrderWhatsApp() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: {
      params: SendOrderWhatsAppParamsDTO
      body?: SendOrderWhatsAppRequestBodyDTO
    }) => sendOrderWhatsApp(input),
    onSuccess: async (_data, variables) => {
      await queryClient.invalidateQueries({
        queryKey: notificationQueryKeys.orderList(
          variables.params.organizationId ?? null,
          variables.params.orderId,
        ),
      })
      await queryClient.invalidateQueries({ queryKey: notificationQueryKeys.orderLists() })
      toast.success('Nota WhatsApp terkirim')
    },
    onError: (error) => toast.error(mutationErrorMessage(error, 'Gagal mengirim nota WhatsApp')),
  })
}

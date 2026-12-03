import { SendWhatsAppInputDTOSchema } from '@babehwash-laundry-beta/shared/contracts'
import { z } from 'zod/v4-mini'
import { apiCall, resolveOrganizationEndpoint } from '@/services/http'
import { NotificationLogDTOSchema } from '@/services/notifications/get'

export const SendOrderWhatsAppParamsDTOSchema = z.object({
  orderId: z.uuid(),
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
})
export type SendOrderWhatsAppParamsDTO = z.infer<typeof SendOrderWhatsAppParamsDTOSchema>

export const SendOrderWhatsAppRequestBodyDTOSchema = z.object({
  whatsappNumber: z.optional(
    z
      .string()
      .check(
        z.trim(),
        z.minLength(8),
        z.maxLength(20),
        z.regex(/^[0-9+]+$/, { error: 'Nomor WhatsApp hanya boleh angka dan +' }),
      ),
  ),
  message: z.optional(z.string().check(z.trim(), z.maxLength(2000))),
})
export type SendOrderWhatsAppRequestBodyDTO = z.infer<typeof SendOrderWhatsAppRequestBodyDTOSchema>

export const SendOrderWhatsAppResponseDTOSchema = z.object({
  notification: NotificationLogDTOSchema,
})
export type SendOrderWhatsAppResponseDTO = z.infer<typeof SendOrderWhatsAppResponseDTOSchema>

export { SendWhatsAppInputDTOSchema }

/** Sends a WhatsApp receipt notification for an order via Fonnte. */
export async function sendOrderWhatsApp({
  params,
  body = {},
}: {
  params: SendOrderWhatsAppParamsDTO
  body?: SendOrderWhatsAppRequestBodyDTO
}): Promise<SendOrderWhatsAppResponseDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/orders/${params.orderId}/send-wa`,
      organizationId: params.organizationId,
    }),
    schema: SendOrderWhatsAppResponseDTOSchema,
    init: { method: 'POST', body: JSON.stringify(body) },
  })
}

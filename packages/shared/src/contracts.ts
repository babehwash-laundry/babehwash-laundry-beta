import { z } from 'zod/v4-mini'
import { AvatarPresetDTOSchema, MembershipDTOSchema, RoleDTOSchema } from './auth'

export * from './laundry/enums'
export * from './laundry/master'
export * from './laundry/orders'
export * from './laundry/operations'
export * from './laundry/setup'

const IsoDateDTOSchema = z
  .string()
  .check(z.regex(/^\d{4}-\d{2}-\d{2}$/, 'format tanggal YYYY-MM-DD'))
const optionalDate = z.optional(IsoDateDTOSchema)
const optionalQuery = z.optional(z.string().check(z.trim(), z.maxLength(120)))

function refineDateRange(
  value: { from?: string | undefined; to?: string | undefined },
  ctx: z.core.$RefinementCtx,
) {
  if (value.from && value.to && value.from > value.to) {
    ctx.issues.push({
      code: 'custom',
      path: ['to'],
      message: 'tanggal akhir harus sama atau setelah tanggal awal',
      input: value.to,
    })
  }
}

export const ListParamsDTOSchema = z.object({
  limit: z.optional(z.coerce.number().check(z.int(), z.minimum(1), z.maximum(100))),
  offset: z.optional(z.coerce.number().check(z.int(), z.minimum(0))),
})

export type ListParamsDTO = z.infer<typeof ListParamsDTOSchema>

export function pageSchema<T extends z.ZodMiniType>(entrySchema: T) {
  return z.object({
    items: z.array(entrySchema),
    limit: z.number().check(z.int(), z.minimum(1)),
    offset: z.number().check(z.int(), z.minimum(0)),
    total: z.number().check(z.int(), z.minimum(0)),
  })
}

export const BOOLEAN_STRING_LIST = ['true', 'false'] as const
export const SORT_DIRECTION_LIST = ['asc', 'desc'] as const

export const ATTACHMENT_MAX_BYTES = 2_097_152
export const ATTACHMENT_MAX_COUNT = 3
export const ATTACHMENT_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const

export const ATTACHMENT_MIME_TYPE_LIST = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const

export type AttachmentMimeTypeDTO = (typeof ATTACHMENT_MIME_TYPE_LIST)[number]

export const AttachmentMimeTypeDTOSchema = z.union([
  z.literal('image/jpeg'),
  z.literal('image/png'),
  z.literal('image/webp'),
  z.literal('application/pdf'),
])

const memberEmailSchema = z.string().check(
  z.trim(),
  z.minLength(1, 'Masukkan email yang valid'),
  z.refine((value) => z.email().safeParse(value).success, 'Masukkan email yang valid'),
)

export function defaultFullNameFromEmail(email: string): string {
  const local = email.trim().split('@')[0]?.trim() ?? ''
  return local.slice(0, 120)
}

export const MemberFullNameDTOSchema = z
  .string()
  .check(
    z.trim(),
    z.minLength(1, 'Masukkan nama lengkap'),
    z.maxLength(120, 'Nama lengkap maksimal 120 karakter'),
  )

export const MemberPasswordDTOSchema = z
  .string()
  .check(
    z.minLength(8, 'Kata sandi minimal 8 karakter'),
    z.maxLength(128, 'Kata sandi maksimal 128 karakter'),
  )

export const MemberDTOSchema = z.object({
  id: z.uuid(),
  organizationId: z.uuid(),
  userId: z.uuid(),
  email: z.email(),
  fullName: z.nullable(z.string()),
  role: RoleDTOSchema,
  outletId: z.nullable(z.uuid()),
  avatarPreset: z._default(AvatarPresetDTOSchema, 'preset-01'),
  hasCustomAvatar: z._default(z.boolean(), false),
  avatarUrl: z._default(z.nullable(z.string()), null),
})

export const MemberListResponseDTOSchema = z.object({
  items: z.array(MemberDTOSchema),
})

export const CreateMemberRequestBodyDTOSchema = z.pipe(
  z.object({
    fullName: z.optional(
      z.string().check(z.trim(), z.maxLength(120, 'Nama lengkap maksimal 120 karakter')),
    ),
    email: memberEmailSchema,
    password: MemberPasswordDTOSchema,
    role: RoleDTOSchema,
    outletId: z.optional(z.nullable(z.uuid())),
  }),
  z.transform((value) => ({
    ...value,
    fullName:
      value.fullName && value.fullName.length > 0
        ? value.fullName
        : defaultFullNameFromEmail(value.email),
  })),
)

export const UpdateMemberRequestBodyDTOSchema = z
  .object({
    fullName: z.optional(MemberFullNameDTOSchema),
    email: z.optional(memberEmailSchema),
    password: z.optional(MemberPasswordDTOSchema),
    role: z.optional(RoleDTOSchema),
    outletId: z.optional(z.nullable(z.uuid())),
  })
  .check(
    z.refine((value) => Object.values(value).some((fieldValue) => fieldValue !== undefined), {
      error: 'minimal satu field',
    }),
  )

export const UpdateProfileRequestBodyDTOSchema = z
  .object({
    fullName: z.optional(z.string().check(z.trim(), z.minLength(1), z.maxLength(120))),
    email: z.optional(z.email()),
    avatarPreset: z.optional(AvatarPresetDTOSchema),
  })
  .check(
    z.refine((value) => Object.values(value).some((fieldValue) => fieldValue !== undefined), {
      error: 'minimal satu field',
    }),
  )

export const AUDIT_ACTION_LIST = ['create', 'update', 'delete'] as const
export type AuditActionDTO = (typeof AUDIT_ACTION_LIST)[number]
export const AuditActionDTOSchema = Object.assign(
  z.union([z.literal('create'), z.literal('update'), z.literal('delete')]),
  { options: AUDIT_ACTION_LIST },
)

export const AUDIT_ENTITY_TYPE_LIST = [
  'member',
  'user_profile',
  'organization',
  'outlet',
  'service',
  'perfume',
  'item_catalog',
  'payment_method',
  'voucher',
  'inventory_item',
  'service_inventory_usage',
  'customer',
  'order',
  'production_stage',
  'delivery_task',
  'notification_log',
] as const

export type AuditEntityTypeDTO = (typeof AUDIT_ENTITY_TYPE_LIST)[number]

export const AuditEntityTypeDTOSchema = Object.assign(
  z.union([
    z.literal('member'),
    z.literal('user_profile'),
    z.literal('organization'),
    z.literal('outlet'),
    z.literal('service'),
    z.literal('perfume'),
    z.literal('item_catalog'),
    z.literal('payment_method'),
    z.literal('voucher'),
    z.literal('inventory_item'),
    z.literal('service_inventory_usage'),
    z.literal('customer'),
    z.literal('order'),
    z.literal('production_stage'),
    z.literal('delivery_task'),
    z.literal('notification_log'),
  ]),
  { options: AUDIT_ENTITY_TYPE_LIST },
)

export const AuditLogDTOSchema = z.object({
  id: z.uuid(),
  organizationId: z.nullable(z.uuid()),
  actorUserId: z.nullable(z.uuid()),
  actorEmail: z.nullable(z.string()),
  actorFullName: z.nullable(z.string()),
  action: AuditActionDTOSchema,
  entityType: AuditEntityTypeDTOSchema,
  entityId: z.uuid(),
  beforeData: z.nullable(z.record(z.string(), z.unknown())),
  afterData: z.nullable(z.record(z.string(), z.unknown())),
  metadata: z.nullable(z.record(z.string(), z.unknown())),
  createdAt: z.string(),
})

export const AuditLogListParamsDTOSchema = z
  .extend(ListParamsDTOSchema, {
    entityType: z.optional(AuditEntityTypeDTOSchema),
    action: z.optional(AuditActionDTOSchema),
    actorUserId: z.optional(z.uuid()),
    entityId: z.optional(z.uuid()),
    q: optionalQuery,
    from: optionalDate,
    to: optionalDate,
  })
  .check(z.superRefine(refineDateRange))

export const AuditLogPageResponseDTOSchema = pageSchema(AuditLogDTOSchema)

export type MemberDTO = z.infer<typeof MemberDTOSchema>
export type MemberListResponseDTO = z.infer<typeof MemberListResponseDTOSchema>
export type CreateMemberRequestBodyDTO = z.infer<typeof CreateMemberRequestBodyDTOSchema>
export type UpdateMemberRequestBodyDTO = z.infer<typeof UpdateMemberRequestBodyDTOSchema>
export type UpdateProfileRequestBodyDTO = z.infer<typeof UpdateProfileRequestBodyDTOSchema>
export type AuditLogDTO = z.infer<typeof AuditLogDTOSchema>
export type AuditLogListParamsDTO = z.infer<typeof AuditLogListParamsDTOSchema>
export type AuditLogPageResponseDTO = z.infer<typeof AuditLogPageResponseDTOSchema>

export const OrganizationDTOSchema = z.object({
  id: z.uuid(),
  name: z.string().check(z.trim(), z.minLength(1), z.maxLength(120)),
  currency: z.string().check(z.trim(), z.regex(/^[A-Z]{3}$/)),
  currencyScale: z.number().check(z.int(), z.minimum(0), z.maximum(4)),
  createdAt: z.string(),
})

export const CreateOrganizationInputSchema = z.object({
  name: z
    .string()
    .check(
      z.trim(),
      z.minLength(1, 'Masukkan nama organisasi'),
      z.maxLength(120, 'Nama organisasi maksimal 120 karakter'),
    ),
  currency: z.optional(
    z.string().check(z.trim(), z.regex(/^[A-Za-z]{3}$/, 'Kode mata uang harus 3 huruf')),
  ),
  currencyScale: z.optional(z.number().check(z.int(), z.minimum(0), z.maximum(4))),
})

export const CreateOrganizationResponseSchema = z.object({
  organization: OrganizationDTOSchema,
  membership: MembershipDTOSchema,
  activeOrganizationId: z.uuid(),
})

const invitationEmailSchema = z.pipe(
  memberEmailSchema,
  z.transform((value) => value.toLowerCase()),
)

export const CreateInvitationInputSchema = z.object({
  email: invitationEmailSchema,
  role: RoleDTOSchema,
  expiresInDays: z.optional(z.number().check(z.int(), z.minimum(1), z.maximum(30))),
})

export const InvitationSummarySchema = z.object({
  id: z.uuid(),
  organizationId: z.uuid(),
  organizationName: z.string().check(z.minLength(1)),
  email: z.email(),
  role: RoleDTOSchema,
  invitedBy: z.nullable(z.uuid()),
  invitedByName: z.optional(z.nullable(z.string())),
  expiresAt: z.string(),
  acceptedAt: z.nullable(z.string()),
  createdAt: z.string(),
})

export const CreateInvitationResponseSchema = z.object({
  invitation: InvitationSummarySchema,
  inviteToken: z.string().check(z.minLength(1)),
})

export const InvitationListResponseSchema = z.object({
  items: z.array(InvitationSummarySchema),
})

export const AcceptInvitationInputSchema = z
  .object({
    token: z.optional(
      z
        .string()
        .check(
          z.trim(),
          z.minLength(1, 'Masukkan kode undangan'),
          z.maxLength(256, 'Kode undangan terlalu panjang'),
        ),
    ),
    invitationId: z.optional(z.uuid()),
  })
  .check(
    z.refine((value) => Boolean(value.token) !== Boolean(value.invitationId), {
      error: 'Berikan token undangan atau invitationId',
    }),
  )

export const AcceptInvitationResponseSchema = z.object({
  invitation: InvitationSummarySchema,
  membership: MembershipDTOSchema,
  activeOrganizationId: z.uuid(),
})

export type OrganizationDTO = z.infer<typeof OrganizationDTOSchema>
export type CreateOrganizationInput = z.infer<typeof CreateOrganizationInputSchema>
export type CreateOrganizationResponse = z.infer<typeof CreateOrganizationResponseSchema>
export type CreateInvitationInput = z.infer<typeof CreateInvitationInputSchema>
export type InvitationSummary = z.infer<typeof InvitationSummarySchema>
export type CreateInvitationResponse = z.infer<typeof CreateInvitationResponseSchema>
export type InvitationListResponse = z.infer<typeof InvitationListResponseSchema>
export type AcceptInvitationInput = z.infer<typeof AcceptInvitationInputSchema>
export type AcceptInvitationResponse = z.infer<typeof AcceptInvitationResponseSchema>

export const CreateOrganizationInputDTOSchema = CreateOrganizationInputSchema
export type CreateOrganizationInputDTO = CreateOrganizationInput
export const CreateOrganizationResponseDTOSchema = CreateOrganizationResponseSchema
export type CreateOrganizationResponseDTO = CreateOrganizationResponse
export const CreateInvitationInputDTOSchema = CreateInvitationInputSchema
export type CreateInvitationInputDTO = CreateInvitationInput
export const InvitationSummaryDTOSchema = InvitationSummarySchema
export type InvitationSummaryDTO = InvitationSummary
export const CreateInvitationResponseDTOSchema = CreateInvitationResponseSchema
export type CreateInvitationResponseDTO = CreateInvitationResponse
export const InvitationListResponseDTOSchema = InvitationListResponseSchema
export type InvitationListResponseDTO = InvitationListResponse
export const AcceptInvitationInputDTOSchema = AcceptInvitationInputSchema
export type AcceptInvitationInputDTO = AcceptInvitationInput
export const AcceptInvitationResponseDTOSchema = AcceptInvitationResponseSchema
export type AcceptInvitationResponseDTO = AcceptInvitationResponse

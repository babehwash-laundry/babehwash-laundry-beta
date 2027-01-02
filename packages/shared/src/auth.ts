import { z } from 'zod/v4-mini'

/** Browser auth uses same-origin `/api/auth/*` BFF HttpOnly cookies (ADR 0009); NEVER expose access/refresh tokens to client JS. */

/** Peran keanggotaan organisasi. Sama dengan enum database `app_role`. */
export const ROLE_LIST = ['owner', 'admin', 'cashier', 'workshop', 'courier', 'viewer'] as const

export type RoleDTO = (typeof ROLE_LIST)[number]

export const RoleDTOSchema = Object.assign(
  z.union([
    z.literal('owner'),
    z.literal('admin'),
    z.literal('cashier'),
    z.literal('workshop'),
    z.literal('courier'),
    z.literal('viewer'),
  ]),
  { options: ROLE_LIST },
)

/** Role yang mengelola master data, void, dan pengaturan organisasi. */
export const MANAGEMENT_ROLE_LIST = ['owner', 'admin'] as const
export type ManagementRoleDTO = (typeof MANAGEMENT_ROLE_LIST)[number]

/** Role operasional lapangan (biasanya terikat outlet). */
export const OPERATIONAL_ROLE_LIST = ['cashier', 'workshop', 'courier'] as const
export type OperationalRoleDTO = (typeof OPERATIONAL_ROLE_LIST)[number]

export const MembershipDTOSchema = z.object({
  organizationId: z.uuid(),
  organizationName: z.string().check(z.minLength(1)),
  role: RoleDTOSchema,
  outletId: z.optional(z.nullable(z.uuid())),
})

export type MembershipDTO = z.infer<typeof MembershipDTOSchema>

export const AVATAR_PRESET_LIST = [
  'preset-01',
  'preset-02',
  'preset-03',
  'preset-04',
  'preset-05',
  'preset-06',
  'preset-07',
  'preset-08',
  'preset-09',
  'preset-10',
  'preset-11',
  'preset-12',
  'preset-13',
  'preset-14',
  'preset-15',
] as const

export type AvatarPresetIdDTO = (typeof AVATAR_PRESET_LIST)[number]

export const AvatarPresetDTOSchema = z.union([
  z.literal('preset-01'),
  z.literal('preset-02'),
  z.literal('preset-03'),
  z.literal('preset-04'),
  z.literal('preset-05'),
  z.literal('preset-06'),
  z.literal('preset-07'),
  z.literal('preset-08'),
  z.literal('preset-09'),
  z.literal('preset-10'),
  z.literal('preset-11'),
  z.literal('preset-12'),
  z.literal('preset-13'),
  z.literal('preset-14'),
  z.literal('preset-15'),
])

export const AVATAR_MAX_BYTES = 2 * 1024 * 1024

/** Pick a random default avatar preset ID from the 15 built-in presets. */
export function pickRandomAvatarPreset(): AvatarPresetIdDTO {
  return AVATAR_PRESET_LIST[Math.floor(Math.random() * AVATAR_PRESET_LIST.length)] ?? 'preset-01'
}

/** Build the static public URL path for a given avatar preset ID. */
export function avatarPresetPath(preset: AvatarPresetIdDTO): string {
  return `/avatars/${preset}.webp`
}

export const MeResponseDTOSchema = z.object({
  user: z.object({
    id: z.uuid(),
    email: z.email(),
    fullName: z.nullable(z.string()),
    avatarPreset: z._default(AvatarPresetDTOSchema, 'preset-01'),
    hasCustomAvatar: z._default(z.boolean(), false),
    avatarUrl: z._default(z.nullable(z.string()), null),
  }),
  memberships: z.array(MembershipDTOSchema),
  activeOrganizationId: z.nullable(z.uuid()),
  setupPending: z.optional(z.boolean()),
})

export type MeResponseDTO = z.infer<typeof MeResponseDTOSchema>

/**
 * Klien login lewat Supabase Auth (email + password), lalu memanggil
 * `Authorization: Bearer <access token>`. Middleware verifikasi JWT menyusul di issue auth.
 */
export const mePath = '/me'

export const BearerAuthorizationDTOSchema = z
  .string({ error: 'Header Authorization wajib' })
  .check(z.regex(/^Bearer\s+\S+$/, { error: 'Authorization harus berupa Bearer token' }))

export function isManagementRole(role: RoleDTO | null | undefined): boolean {
  return role === 'owner' || role === 'admin'
}

export function isOperationalRole(role: RoleDTO | null | undefined): boolean {
  return role === 'cashier' || role === 'workshop' || role === 'courier'
}

export function canManageMasterData(role: RoleDTO | null | undefined): boolean {
  return isManagementRole(role)
}

export function canSubmitPosOrder(role: RoleDTO | null | undefined): boolean {
  return role === 'owner' || role === 'admin' || role === 'cashier'
}

export function canRunProduction(role: RoleDTO | null | undefined): boolean {
  return role === 'owner' || role === 'admin' || role === 'workshop'
}

export function canRunDelivery(role: RoleDTO | null | undefined): boolean {
  return role === 'owner' || role === 'admin' || role === 'cashier' || role === 'courier'
}

export function canApproveVoid(role: RoleDTO | null | undefined): boolean {
  return isManagementRole(role)
}

/** Compatibility aliases kept until Task 15 removes barrel/legacy names. */
export const RoleSchema = RoleDTOSchema
export const roleSchema = RoleDTOSchema
export type Role = RoleDTO
export const MembershipSchema = MembershipDTOSchema
export type Membership = MembershipDTO
export const AVATAR_PRESETS = AVATAR_PRESET_LIST
export type AvatarPresetId = AvatarPresetIdDTO
export const avatarPresetSchema = AvatarPresetDTOSchema
export const MeResponseSchema = MeResponseDTOSchema
export type MeResponse = MeResponseDTO
export const bearerAuthorizationSchema = BearerAuthorizationDTOSchema

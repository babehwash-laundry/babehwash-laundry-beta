import { ROLE_LIST, RoleDTOSchema, type RoleDTO } from '@babehwash-laundry-beta/shared/auth'
import {
  CreateMemberRequestBodyDTOSchema,
  UpdateMemberRequestBodyDTOSchema,
  type CreateMemberRequestBodyDTO,
  type MemberDTO,
  type UpdateMemberRequestBodyDTO,
} from '@babehwash-laundry-beta/shared/contracts'
import { z } from 'zod/v4-mini'
function resolveActiveOrganizationId(organizationId?: string | null): string {
  const trimmed = (organizationId ?? '').trim()
  if (!trimmed) throw new Error('Organisasi aktif tidak tersedia')
  return trimmed
}
import { ApiClientRequestError } from '@/services/http'
import { deleteMember as deleteMemberRequest } from '@/services/members/delete'
import { getMemberList } from '@/services/members/get'
import { updateMember as updateMemberRequest } from '@/services/members/patch'
import { createMember as createMemberRequest } from '@/services/members/post'

export class MembersApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message)
    this.name = 'MembersApiError'
  }
}

export const MemberCreateInputDTOSchema = z.object({
  fullName: z.string(),
  email: z.string(),
  password: z.string(),
  role: RoleDTOSchema,
})

export type MemberCreateInput = z.infer<typeof MemberCreateInputDTOSchema>

export const MemberCreateErrorsDTOSchema = z.object({
  fullName: z.optional(z.string()),
  email: z.optional(z.string()),
  password: z.optional(z.string()),
  role: z.optional(z.string()),
})

export type MemberCreateErrors = z.infer<typeof MemberCreateErrorsDTOSchema>

export const MemberEditInputDTOSchema = MemberCreateInputDTOSchema
export type MemberEditInput = z.infer<typeof MemberEditInputDTOSchema>

export const MemberEditErrorsDTOSchema = z.object({
  fullName: z.optional(z.string()),
  email: z.optional(z.string()),
  password: z.optional(z.string()),
  role: z.optional(z.string()),
  form: z.optional(z.string()),
})

export type MemberEditErrors = z.infer<typeof MemberEditErrorsDTOSchema>

export function validateMemberCreate(
  input: MemberCreateInput,
): { ok: true; value: CreateMemberRequestBodyDTO } | { ok: false; errors: MemberCreateErrors } {
  const parsed = CreateMemberRequestBodyDTOSchema.safeParse(input)
  if (parsed.success) return { ok: true, value: parsed.data }
  const errors: MemberCreateErrors = {}
  for (const issue of parsed.error.issues) {
    const key = issue.path[0]
    if (key === 'fullName' || key === 'email' || key === 'password' || key === 'role') {
      errors[key] ??= issue.message
    }
  }
  if (!errors.role && !ROLE_LIST.includes(input.role)) {
    errors.role = 'Pilih peran'
  }
  return { ok: false, errors }
}

export function validateMemberUpdate(
  input: MemberEditInput,
  initial: { fullName: string | null; email: string; role: RoleDTO },
): { ok: true; value: UpdateMemberRequestBodyDTO } | { ok: false; errors: MemberEditErrors } {
  const candidate: Record<string, unknown> = {}
  const trimmedFullName = input.fullName.trim()
  const initialFullName = (initial.fullName ?? '').trim()
  if (trimmedFullName !== initialFullName) {
    candidate.fullName = input.fullName
  }

  const normalizedEmail = input.email.trim().toLowerCase()
  const initialEmail = initial.email.trim().toLowerCase()
  if (normalizedEmail !== initialEmail) {
    candidate.email = input.email
  }

  if (input.role !== initial.role) {
    candidate.role = input.role
  }

  if (input.password.length > 0) {
    candidate.password = input.password
  }

  const parsed = UpdateMemberRequestBodyDTOSchema.safeParse(candidate)
  if (parsed.success) return { ok: true, value: parsed.data }

  const errors: MemberEditErrors = {}
  for (const issue of parsed.error.issues) {
    const key = issue.path[0]
    if (key === 'fullName' || key === 'email' || key === 'password' || key === 'role') {
      errors[key] ??= issue.message
    } else if (issue.path.length === 0) {
      errors.form ??= 'Tidak ada perubahan untuk disimpan'
    }
  }
  return { ok: false, errors }
}

async function runMembersCall<T>(executor: () => Promise<T>): Promise<T> {
  try {
    return await executor()
  } catch (error) {
    if (error instanceof ApiClientRequestError) {
      throw new MembersApiError(error.status, error.code, error.message)
    }
    throw error
  }
}

export async function fetchMembers(organizationIdOverride?: string | null): Promise<MemberDTO[]> {
  const organizationId = resolveActiveOrganizationId(organizationIdOverride)
  return await runMembersCall(async () => {
    const { items: memberList } = await getMemberList({ organizationId })
    return memberList
  })
}

export async function createMember(
  input: CreateMemberRequestBodyDTO,
  organizationIdOverride?: string | null,
): Promise<MemberDTO> {
  const organizationId = resolveActiveOrganizationId(organizationIdOverride)
  return await runMembersCall(() =>
    createMemberRequest({
      params: { organizationId },
      body: input,
    }),
  )
}

export async function updateMember(
  membershipId: string,
  input: UpdateMemberRequestBodyDTO,
  organizationIdOverride?: string | null,
): Promise<MemberDTO> {
  const organizationId = resolveActiveOrganizationId(organizationIdOverride)
  return await runMembersCall(() =>
    updateMemberRequest({
      params: { membershipId, organizationId },
      body: input,
    }),
  )
}

export async function deleteMember(
  membershipId: string,
  organizationIdOverride?: string | null,
): Promise<void> {
  const organizationId = resolveActiveOrganizationId(organizationIdOverride)
  await runMembersCall(() =>
    deleteMemberRequest({
      membershipId,
      organizationId,
    }),
  )
}

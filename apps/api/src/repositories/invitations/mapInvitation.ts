import type { RoleDTO } from '@babehwash-laundry-beta/shared/auth'
import type { InvitationSummary } from '@babehwash-laundry-beta/shared/contracts'

export type InvitationRecordInput = {
  id: string
  organizationId: string
  organizationName: string
  email: string
  role: RoleDTO
  invitedBy: string | null
  invitedByName?: string | null
  expiresAt: Date | string
  acceptedAt: Date | string | null
  createdAt: Date | string
}

function toIsoString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : String(value)
}

/** Maps a persisted invitation row and organization context into the shared InvitationSummary DTO. */
export function toInvitationSummary(row: InvitationRecordInput): InvitationSummary {
  return {
    id: row.id,
    organizationId: row.organizationId,
    organizationName: row.organizationName,
    email: row.email,
    role: row.role,
    invitedBy: row.invitedBy,
    invitedByName: row.invitedByName ?? null,
    expiresAt: toIsoString(row.expiresAt),
    acceptedAt: row.acceptedAt ? toIsoString(row.acceptedAt) : null,
    createdAt: toIsoString(row.createdAt),
  }
}

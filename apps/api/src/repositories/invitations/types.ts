import type { CreateInvitationInput } from '@babehwash-laundry-beta/shared/contracts'
import type { AuditActor } from '../../db/types'

export class InvitationError extends Error {
  constructor(
    readonly status: 400 | 403 | 404 | 409 | 410,
    readonly code: string,
    message: string,
  ) {
    super(message)
    this.name = 'InvitationError'
  }
}

export type CreateInvitationParams = {
  organizationId: string
  invitedByUserId: string
  input: CreateInvitationInput
  actor?: AuditActor | undefined
}

export type AcceptInvitationParams = {
  userId: string
  email: string
  tokenHash?: string | undefined
  invitationId?: string | undefined
  actor?: AuditActor | undefined
}

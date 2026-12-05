import type { CreateOrganizationInput } from '@babehwash-laundry-beta/shared/contracts'
import type { AuditActor } from '../../db/types'

export class OrganizationError extends Error {
  constructor(
    readonly status: 400 | 403 | 404 | 409,
    readonly code: string,
    message: string,
  ) {
    super(message)
    this.name = 'OrganizationError'
  }
}

export type CreateOrganizationParams = {
  userId: string
  email: string
  fullName: string | null
  input: CreateOrganizationInput
  actor?: AuditActor | undefined
}

export type SetActiveOrganizationParams = {
  userId: string
  organizationId: string
  actor?: AuditActor | undefined
}

export type SetActiveOrganizationResult = {
  activeOrganizationId: string
}

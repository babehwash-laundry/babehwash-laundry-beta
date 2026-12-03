import type {
  CreateCustomerInputDTO,
  CustomerDTO,
  OrderSummaryDTO,
  PaginationParamsDTO,
} from '@babehwash-laundry-beta/shared/contracts'
import type { AuditActor } from '../../db/types'

export type CustomerListParams = PaginationParamsDTO & {
  outletId?: string
}

export type CustomerPage = {
  items: CustomerDTO[]
  page: number
  pageSize: number
  total: number
}

export type UpdateCustomerInput = {
  outletId?: string | null
  fullName?: string
  whatsappNumber?: string
  address?: string | null
  notes?: string | null
}

export type CustomersRepository = {
  listCustomers(organizationId: string, params: CustomerListParams): Promise<CustomerPage>
  getCustomer(organizationId: string, customerId: string): Promise<CustomerDTO | null>
  createCustomer(
    organizationId: string,
    input: CreateCustomerInputDTO,
    actor?: AuditActor,
  ): Promise<CustomerDTO>
  updateCustomer(
    organizationId: string,
    customerId: string,
    input: UpdateCustomerInput,
    actor?: AuditActor,
  ): Promise<CustomerDTO | null>
  deleteCustomer(
    organizationId: string,
    customerId: string,
    actor?: AuditActor,
  ): Promise<'deleted' | 'missing' | 'conflict'>
  listCustomerOrders(
    organizationId: string,
    customerId: string,
    params: PaginationParamsDTO,
  ): Promise<{ items: OrderSummaryDTO[]; page: number; pageSize: number; total: number }>
}

export class DomainError extends Error {
  readonly code: 'validation_error' | 'conflict' | 'not_found' | 'forbidden'

  constructor(code: DomainError['code'], message: string) {
    super(message)
    this.name = 'DomainError'
    this.code = code
  }
}

import type {
  CreateOrderInputDTO,
  OrderDetailDTO,
  OrderItemDTO,
  OrderKpiSummaryDTO,
  OrderListParamsDTO,
  OrderPaymentInputDTO,
  OrderSummaryDTO,
  PublicReceiptDTO,
  RequestVoidInputDTO,
} from '@babehwash-laundry-beta/shared/contracts'
import type { AuditActor } from '../../db/types'

export type OrderPage = {
  items: OrderSummaryDTO[]
  page: number
  pageSize: number
  total: number
}

export type OrdersRepository = {
  createOrder(
    organizationId: string,
    input: CreateOrderInputDTO,
    actor?: AuditActor,
  ): Promise<OrderDetailDTO>
  listOrders(organizationId: string, params: OrderListParamsDTO): Promise<OrderPage>
  getOrder(organizationId: string, orderId: string): Promise<OrderDetailDTO | null>
  getOrderSummary(
    organizationId: string,
    params?: { outletId?: string },
  ): Promise<OrderKpiSummaryDTO>
  addPayment(
    organizationId: string,
    orderId: string,
    input: OrderPaymentInputDTO,
    actor?: AuditActor,
  ): Promise<OrderDetailDTO>
  setItemPhoto(
    organizationId: string,
    orderId: string,
    itemId: string,
    photoObjectKey: string,
    actor?: AuditActor,
  ): Promise<OrderItemDTO>
  requestVoid(
    organizationId: string,
    orderId: string,
    input: RequestVoidInputDTO,
    actor?: AuditActor,
  ): Promise<OrderDetailDTO>
  approveVoid(organizationId: string, orderId: string, actor?: AuditActor): Promise<OrderDetailDTO>
  rejectVoid(organizationId: string, orderId: string, actor?: AuditActor): Promise<OrderDetailDTO>
  getPublicReceipt(token: string): Promise<PublicReceiptDTO | null>
}

export type { AuditActor }

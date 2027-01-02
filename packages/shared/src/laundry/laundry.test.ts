import { describe, expect, it } from 'vitest'
import { PRODUCTION_STAGE_LIST, ProductionStageDTOSchema } from './enums'
import { CreateServiceInputDTOSchema, ServiceDTOSchema } from './master'
import { ProductionCheckInputDTOSchema, ProductionOrderDetailDTOSchema } from './operations'
import {
  CreateCustomerInputDTOSchema,
  CreateOrderInputDTOSchema,
  OrderLineDTOSchema,
  PublicReceiptDTOSchema,
} from './orders'

const outletId = '10000000-0000-4000-8000-000000000010'
const customerId = '10000000-0000-4000-8000-000000000011'
const serviceId = '10000000-0000-4000-8000-000000000012'
const paymentMethodId = '10000000-0000-4000-8000-000000000013'
const orderId = '10000000-0000-4000-8000-000000000014'

describe('laundry contracts', () => {
  it('exposes twelve production stages and validates stage literals', () => {
    expect(PRODUCTION_STAGE_LIST).toHaveLength(12)
    expect(PRODUCTION_STAGE_LIST[0]).toBe('input')
    expect(PRODUCTION_STAGE_LIST[11]).toBe('rak_penyimpanan')
    expect(ProductionStageDTOSchema.safeParse('cuci').success).toBe(true)
    expect(ProductionStageDTOSchema.safeParse('steam').success).toBe(false)
  })

  it('requires customer fullName and whatsappNumber', () => {
    const valid = CreateCustomerInputDTOSchema.parse({
      fullName: 'Siti Aminah',
      whatsappNumber: '6281234567890',
    })
    expect(valid.fullName).toBe('Siti Aminah')
    expect(valid.whatsappNumber).toBe('6281234567890')

    expect(CreateCustomerInputDTOSchema.safeParse({ fullName: 'Siti' }).success).toBe(false)
    expect(
      CreateCustomerInputDTOSchema.safeParse({
        fullName: '',
        whatsappNumber: '6281234567890',
      }).success,
    ).toBe(false)
    expect(
      CreateCustomerInputDTOSchema.safeParse({
        fullName: 'Siti',
        whatsappNumber: 'abc',
      }).success,
    ).toBe(false)
  })

  it('requires at least one order line on create order', () => {
    const valid = CreateOrderInputDTOSchema.parse({
      outletId,
      customerId,
      fulfillmentType: 'in_store',
      paymentTiming: 'pay_now',
      lines: [{ serviceId, quantity: 2 }],
      initialPayment: { paymentMethodId, amount: 25000 },
    })
    expect(valid.lines).toHaveLength(1)

    expect(
      CreateOrderInputDTOSchema.safeParse({
        outletId,
        customerId,
        fulfillmentType: 'in_store',
        paymentTiming: 'pay_later',
        lines: [],
      }).success,
    ).toBe(false)
  })

  it('requires rackCode when completing rak_penyimpanan stage', () => {
    expect(
      ProductionCheckInputDTOSchema.safeParse({
        orderId,
        stage: 'cuci',
      }).success,
    ).toBe(true)

    expect(
      ProductionCheckInputDTOSchema.safeParse({
        orderId,
        stage: 'rak_penyimpanan',
      }).success,
    ).toBe(false)

    expect(
      ProductionCheckInputDTOSchema.parse({
        orderId,
        stage: 'rak_penyimpanan',
        rackCode: 'A-12',
      }).rackCode,
    ).toBe('A-12')
  })

  it('ProductionOrderDetailDTOSchema keeps requiredStages and stageLogs', () => {
    const detail = ProductionOrderDetailDTOSchema.parse({
      orderId,
      orderNumber: 'BW-001',
      outletId,
      customerName: 'Siti Aminah',
      customerWhatsapp: '6281234567890',
      status: 'in_production',
      qrCodePayload: 'BW-001',
      rackCode: null,
      requiredStages: ['input', 'cuci', 'rak_penyimpanan'],
      completedStages: ['input'],
      remainingStages: ['cuci', 'rak_penyimpanan'],
      stageLogs: [
        {
          stage: 'input',
          completedBy: customerId,
          completedByName: 'Kasir Utama',
          completedAt: '2026-03-01T03:00:00.000Z',
          rackCode: null,
        },
      ],
      lines: [
        {
          id: serviceId,
          serviceId,
          serviceName: 'Cuci Satuan',
          workflowSteps: ['input', 'cuci', 'rak_penyimpanan'],
          items: [],
        },
      ],
      createdAt: '2026-03-01T02:00:00.000Z',
    })

    expect(detail.requiredStages).toEqual(['input', 'cuci', 'rak_penyimpanan'])
    expect(detail.stageLogs).toHaveLength(1)
    expect(
      ProductionOrderDetailDTOSchema.safeParse({
        ...detail,
        requiredStages: undefined,
      }).success,
    ).toBe(false)
  })

  it('validates nullable termsAndConditions on service, order line, and public receipt schemas', () => {
    const baseInput = {
      name: 'Cuci Kiloan',
      code: 'KILO',
      pricingUnit: 'kg' as const,
      unitPrice: 8000,
      workflowSteps: ['input', 'cuci'] as const,
    }
    expect(CreateServiceInputDTOSchema.safeParse(baseInput).success).toBe(true)
    expect(
      CreateServiceInputDTOSchema.safeParse({ ...baseInput, termsAndConditions: null }).success,
    ).toBe(true)
    expect(
      CreateServiceInputDTOSchema.safeParse({ ...baseInput, termsAndConditions: 'Minimal 3 kg.' })
        .success,
    ).toBe(true)
    expect(
      CreateServiceInputDTOSchema.safeParse({ ...baseInput, termsAndConditions: 'x'.repeat(4001) })
        .success,
    ).toBe(false)

    const now = '2026-03-01T02:00:00.000Z'
    expect(
      ServiceDTOSchema.safeParse({
        id: serviceId,
        organizationId: outletId,
        outletId: null,
        ...baseInput,
        estimatedHours: 48,
        termsAndConditions: 'Minimal 3 kg.',
        isActive: true,
        createdAt: now,
        updatedAt: now,
      }).success,
    ).toBe(true)
    expect(
      ServiceDTOSchema.safeParse({
        id: serviceId,
        organizationId: outletId,
        outletId: null,
        ...baseInput,
        estimatedHours: 48,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      }).success,
    ).toBe(false)

    const line = {
      id: serviceId,
      orderId,
      serviceId,
      serviceName: 'Cuci Kiloan',
      pricingUnit: 'kg' as const,
      quantity: 2,
      unitPrice: 8000,
      lineTotal: 16000,
      workflowSteps: ['input', 'cuci'] as const,
      termsAndConditions: 'Minimal 3 kg.',
      items: [],
    }
    expect(OrderLineDTOSchema.safeParse(line).success).toBe(true)
    expect(OrderLineDTOSchema.safeParse({ ...line, termsAndConditions: null }).success).toBe(true)
    expect(OrderLineDTOSchema.safeParse({ ...line, termsAndConditions: undefined }).success).toBe(
      false,
    )

    const receipt = {
      orderNumber: 'BW-001',
      outletName: 'Babehwash Ciputat',
      customerName: 'Siti Aminah',
      status: 'received' as const,
      paymentStatus: 'unpaid' as const,
      fulfillmentType: 'in_store' as const,
      subtotal: 16000,
      discount: 0,
      tax: 0,
      serviceFee: 0,
      total: 16000,
      paidAmount: 0,
      lines: [
        {
          serviceName: 'Cuci Kiloan',
          quantity: 2,
          pricingUnit: 'kg' as const,
          lineTotal: 16000,
          termsAndConditions: 'Minimal 3 kg.',
        },
      ],
      createdAt: now,
    }
    expect(PublicReceiptDTOSchema.safeParse(receipt).success).toBe(true)
    expect(
      PublicReceiptDTOSchema.safeParse({
        ...receipt,
        lines: [{ ...receipt.lines[0]!, termsAndConditions: undefined }],
      }).success,
    ).toBe(false)
  })
})

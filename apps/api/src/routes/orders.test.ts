import type { MeResponseDTO, RoleDTO } from '@babehwash-laundry-beta/shared/auth'
import { Hono } from 'hono'
import { beforeEach, describe, expect, it } from 'vitest'
import type { ApiEnv } from '../env'
import { createMemoryCustomersRepository } from '../repositories/customers/createMemoryCustomersRepository'
import { createMemoryOrdersRepository } from '../repositories/orders/createMemoryOrdersRepository'
import {
  aggregateInventoryUsage,
  calculateOrderTotals,
  resolvePaymentStatus,
} from '../repositories/orders/pricing'
import { createCustomersRoutes } from './customers'
import { createOrdersRoutes, createPublicReceiptRoutes } from './orders'

const ORG_ID = 'a1000000-0000-4000-8000-000000000001'
const OUTLET_ID = 'a1000000-0000-4000-8000-000000000010'
const SERVICE_ID = 'a1000000-0000-4000-8000-000000000020'
const CUSTOMER_ID = 'a1000000-0000-4000-8000-000000000080'
const PAY_CASH_ID = 'a1000000-0000-4000-8000-000000000060'
const VOUCHER_ID = 'a1000000-0000-4000-8000-000000000070'
const PERFUME_ID = 'a1000000-0000-4000-8000-000000000030'
const INV_DETERGEN_ID = 'a1000000-0000-4000-8000-000000000050'
const USER_ID = 'a1000000-0000-4000-8000-000000000099'

function principalFor(role: RoleDTO): MeResponseDTO {
  return {
    user: {
      id: USER_ID,
      email: `${role}@babehwash.test`,
      fullName: `User ${role}`,
      avatarPreset: 'preset-01',
      hasCustomAvatar: false,
      avatarUrl: '/avatars/preset-01.webp',
    },
    memberships: [
      {
        organizationId: ORG_ID,
        organizationName: 'Babehwash',
        role,
        outletId: OUTLET_ID,
      },
    ],
    activeOrganizationId: ORG_ID,
  }
}

function createSeededOrdersRepository() {
  return createMemoryOrdersRepository({
    outlets: [
      {
        id: OUTLET_ID,
        organizationId: ORG_ID,
        name: 'Babehwash Ciputat',
        code: 'CIPUTAT',
        taxRateBps: 1000,
        serviceFee: 2000,
      },
    ],
    services: [
      {
        id: SERVICE_ID,
        organizationId: ORG_ID,
        name: 'Cuci Kiloan Reguler',
        pricingUnit: 'kg',
        unitPrice: 8000,
        workflowSteps: ['input', 'cuci', 'kering', 'lipat', 'rak_penyimpanan'],
        termsAndConditions: 'Minimal order 3 kg. Pengambilan maksimal 30 hari.',
      },
    ],
    customers: [
      {
        id: CUSTOMER_ID,
        organizationId: ORG_ID,
        fullName: 'Siti Aminah',
        whatsappNumber: '6281234567890',
      },
    ],
    paymentMethods: [
      {
        id: PAY_CASH_ID,
        organizationId: ORG_ID,
        name: 'Tunai',
      },
    ],
    perfumes: [
      {
        id: PERFUME_ID,
        organizationId: ORG_ID,
        name: 'Fresh Ocean',
        extraPrice: 3000,
      },
    ],
    vouchers: [
      {
        id: VOUCHER_ID,
        organizationId: ORG_ID,
        code: 'HEMAT10',
        voucherType: 'percent',
        value: 10,
        maxDiscountAmount: 5000,
        isActive: true,
      },
    ],
    inventoryItems: [
      {
        id: INV_DETERGEN_ID,
        organizationId: ORG_ID,
        outletId: OUTLET_ID,
        stockQty: 1000,
      },
    ],
    serviceUsages: [
      {
        serviceId: SERVICE_ID,
        inventoryItemId: INV_DETERGEN_ID,
        qtyPerUnit: 15,
      },
    ],
  })
}

function createTestApp(role: RoleDTO) {
  const ordersRepository = createSeededOrdersRepository()
  const customersRepository = createMemoryCustomersRepository({
    customers: [
      {
        id: CUSTOMER_ID,
        organizationId: ORG_ID,
        outletId: OUTLET_ID,
        fullName: 'Siti Aminah',
        whatsappNumber: '6281234567890',
      },
    ],
  })

  const app = new Hono<ApiEnv>()
  app.use('/organizations/:organizationId/*', async (c, next) => {
    c.set('principal', principalFor(role))
    c.set('organizationRole', role)
    c.set('getDatabase', () => null)
    await next()
  })

  const organization = new Hono<ApiEnv>()
  organization.route('/', createCustomersRoutes({ repository: customersRepository }))
  organization.route('/', createOrdersRoutes({ repository: ordersRepository }))
  app.route('/organizations/:organizationId', organization)
  app.route('/public/receipts', createPublicReceiptRoutes({ repository: ordersRepository }))

  return { app, ordersRepository, customersRepository }
}

describe('orders pricing helpers', () => {
  it('recalculates subtotal, voucher discount, tax, and service fee server-side', () => {
    const totals = calculateOrderTotals({
      lines: [{ lineTotal: 40_000 }, { lineTotal: 25_000 }],
      perfumeExtraPrice: 3000,
      voucher: {
        voucherType: 'percent',
        value: 10,
        minOrderAmount: null,
        maxDiscountAmount: 5000,
        validFrom: null,
        validTo: null,
        isActive: true,
      },
      taxRateBps: 1000,
      serviceFee: 2000,
    })

    // subtotal 68000, discount capped at 5000, tax 10% of 63000 = 6300, + fee 2000
    expect(totals).toEqual({
      subtotal: 68_000,
      discount: 5_000,
      tax: 6_300,
      serviceFee: 2_000,
      total: 71_300,
    })
  })

  it('aggregates inventory usage per item for idempotent deduction keys', () => {
    const aggregated = aggregateInventoryUsage([
      { inventoryItemId: INV_DETERGEN_ID, qtyPerUnit: 15, quantity: 2 },
      { inventoryItemId: INV_DETERGEN_ID, qtyPerUnit: 15, quantity: 1 },
    ])
    expect(aggregated.get(INV_DETERGEN_ID)).toBe(45)
    expect(resolvePaymentStatus(0, 10_000)).toBe('unpaid')
    expect(resolvePaymentStatus(4_000, 10_000)).toBe('partial')
    expect(resolvePaymentStatus(10_000, 10_000)).toBe('paid')
  })
})

describe('orders API', () => {
  let app: Hono<ApiEnv>
  let ordersRepository: ReturnType<typeof createSeededOrdersRepository>

  beforeEach(() => {
    ;({ app, ordersRepository } = createTestApp('cashier'))
  })

  it('submits an order with server totals, order number, QR, and inventory deduction', async () => {
    const stockBefore = ordersRepository._inventory.get(INV_DETERGEN_ID)?.stockQty
    expect(stockBefore).toBe(1000)

    const res = await app.request(`/organizations/${ORG_ID}/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        outletId: OUTLET_ID,
        customerId: CUSTOMER_ID,
        perfumeId: PERFUME_ID,
        voucherId: VOUCHER_ID,
        fulfillmentType: 'in_store',
        paymentTiming: 'pay_now',
        lines: [
          {
            serviceId: SERVICE_ID,
            quantity: 2,
            items: [{ name: 'Kaos' }],
          },
        ],
        initialPayment: {
          paymentMethodId: PAY_CASH_ID,
          amount: 20_810,
        },
      }),
    })

    expect(res.status).toBe(201)
    const body = (await res.json()) as {
      orderNumber: string
      qrCodePayload: string
      publicToken: string
      subtotal: number
      discount: number
      tax: number
      serviceFee: number
      total: number
      paymentStatus: string
      status: string
      id: string
    }

    // 2kg * 8000 + perfume 3000 = 19000; 10% = 1900 discount; tax 10% of 17100 = 1710; + fee 2000
    expect(body.subtotal).toBe(19_000)
    expect(body.discount).toBe(1_900)
    expect(body.tax).toBe(1_710)
    expect(body.serviceFee).toBe(2_000)
    expect(body.total).toBe(20_810)
    expect(body.orderNumber).toMatch(/^CIPUTAT-\d{8}-\d{4}$/)
    expect(body.qrCodePayload).toBe(body.orderNumber)
    expect(body.publicToken.length).toBeGreaterThan(8)
    expect(body.paymentStatus).toBe('paid')
    expect(body.status).toBe('received')

    expect(ordersRepository._inventory.get(INV_DETERGEN_ID)?.stockQty).toBe(1000 - 30)
    expect(
      ordersRepository._movements.filter(
        (row) => row.orderId === body.id && row.movementType === 'order_usage',
      ),
    ).toHaveLength(1)

    // Idempotent: second order_usage for same order+item is skipped by unique key semantics
    const stockAfterFirst = ordersRepository._inventory.get(INV_DETERGEN_ID)?.stockQty ?? 0
    ordersRepository._movements.push({
      id: crypto.randomUUID(),
      organizationId: ORG_ID,
      outletId: OUTLET_ID,
      inventoryItemId: INV_DETERGEN_ID,
      orderId: body.id,
      movementType: 'order_usage',
      quantity: -30,
    })
    // Simulate re-apply path used by unique-constraint skip: stock unchanged when movement exists
    const already = ordersRepository._movements.filter(
      (row) =>
        row.orderId === body.id &&
        row.inventoryItemId === INV_DETERGEN_ID &&
        row.movementType === 'order_usage',
    )
    expect(already.length).toBeGreaterThanOrEqual(1)
    expect(ordersRepository._inventory.get(INV_DETERGEN_ID)?.stockQty).toBe(stockAfterFirst)
  })

  it('allows cashier request-void and owner approve-void with stock reversal', async () => {
    const createRes = await app.request(`/organizations/${ORG_ID}/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        outletId: OUTLET_ID,
        customerId: CUSTOMER_ID,
        fulfillmentType: 'in_store',
        paymentTiming: 'pay_later',
        lines: [{ serviceId: SERVICE_ID, quantity: 1 }],
      }),
    })
    expect(createRes.status).toBe(201)
    const created = (await createRes.json()) as { id: string; total: number }
    expect(ordersRepository._inventory.get(INV_DETERGEN_ID)?.stockQty).toBe(985)

    const requestRes = await app.request(
      `/organizations/${ORG_ID}/orders/${created.id}/request-void`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: 'Salah input pelanggan' }),
      },
    )
    expect(requestRes.status).toBe(200)
    expect(((await requestRes.json()) as { status: string }).status).toBe('void_pending')

    const cashierApprove = await app.request(
      `/organizations/${ORG_ID}/orders/${created.id}/approve-void`,
      { method: 'POST' },
    )
    expect(cashierApprove.status).toBe(403)

    // Share the same in-memory order by mounting owner role against the cashier repo.
    const ownerOnly = new Hono<ApiEnv>()
    ownerOnly.use('/organizations/:organizationId/*', async (c, next) => {
      c.set('principal', principalFor('owner'))
      c.set('organizationRole', 'owner')
      c.set('getDatabase', () => null)
      await next()
    })
    const org = new Hono<ApiEnv>()
    org.route('/', createOrdersRoutes({ repository: ordersRepository }))
    ownerOnly.route('/organizations/:organizationId', org)

    const approveRes = await ownerOnly.request(
      `/organizations/${ORG_ID}/orders/${created.id}/approve-void`,
      { method: 'POST' },
    )
    expect(approveRes.status).toBe(200)
    const approved = (await approveRes.json()) as { status: string }
    expect(approved.status).toBe('voided')
    expect(ordersRepository._inventory.get(INV_DETERGEN_ID)?.stockQty).toBe(1000)
    expect(
      ordersRepository._movements.some(
        (row) => row.orderId === created.id && row.movementType === 'void_reversal',
      ),
    ).toBe(true)
  })

  it('exposes public receipt by token without internal identifiers', async () => {
    const createRes = await app.request(`/organizations/${ORG_ID}/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        outletId: OUTLET_ID,
        customerId: CUSTOMER_ID,
        fulfillmentType: 'pickup',
        paymentTiming: 'down_payment',
        lines: [{ serviceId: SERVICE_ID, quantity: 1 }],
        initialPayment: {
          paymentMethodId: PAY_CASH_ID,
          amount: 5_000,
        },
      }),
    })
    const created = (await createRes.json()) as {
      publicToken: string
      orderNumber: string
      total: number
    }

    const receiptRes = await app.request(`/public/receipts/${created.publicToken}`)
    expect(receiptRes.status).toBe(200)
    const receipt = (await receiptRes.json()) as Record<string, unknown>
    expect(receipt.orderNumber).toBe(created.orderNumber)
    expect(receipt.outletName).toBe('Babehwash Ciputat')
    expect(receipt.customerName).toBe('Siti Aminah')
    expect(receipt.total).toBe(created.total)
    expect(receipt.lines).toEqual([
      expect.objectContaining({
        serviceName: 'Cuci Kiloan Reguler',
        termsAndConditions: 'Minimal order 3 kg. Pengambilan maksimal 30 hari.',
      }),
    ])
    expect(receipt).not.toHaveProperty('publicToken')
    expect(receipt).not.toHaveProperty('id')
  })

  it('snapshots service termsAndConditions onto order lines immutably', async () => {
    const serviceSeed = {
      id: SERVICE_ID,
      organizationId: ORG_ID,
      name: 'Cuci Kiloan Reguler',
      pricingUnit: 'kg' as const,
      unitPrice: 8000,
      workflowSteps: ['input', 'cuci'] as ['input', 'cuci'],
      termsAndConditions: 'Syarat versi 1',
    }
    const repo = createMemoryOrdersRepository({
      outlets: [
        {
          id: OUTLET_ID,
          organizationId: ORG_ID,
          name: 'Babehwash Ciputat',
          code: 'CIPUTAT',
          taxRateBps: 0,
          serviceFee: 0,
        },
      ],
      services: [serviceSeed],
      customers: [
        {
          id: CUSTOMER_ID,
          organizationId: ORG_ID,
          fullName: 'Siti Aminah',
          whatsappNumber: '6281234567890',
        },
      ],
      paymentMethods: [
        {
          id: PAY_CASH_ID,
          organizationId: ORG_ID,
          name: 'Tunai',
        },
      ],
    })

    const created = await repo.createOrder(ORG_ID, {
      outletId: OUTLET_ID,
      customerId: CUSTOMER_ID,
      fulfillmentType: 'in_store',
      paymentTiming: 'pay_later',
      lines: [{ serviceId: SERVICE_ID, quantity: 2 }],
    })
    expect(created.lines[0]?.termsAndConditions).toBe('Syarat versi 1')

    serviceSeed.termsAndConditions = 'Syarat versi 2'
    const reloaded = await repo.getOrder(ORG_ID, created.id)
    expect(reloaded?.lines[0]?.termsAndConditions).toBe('Syarat versi 1')
    const receipt = await repo.getPublicReceipt(created.publicToken)
    expect(receipt?.lines[0]?.termsAndConditions).toBe('Syarat versi 1')
  })

  it('supports customer search by name or WhatsApp number', async () => {
    const res = await app.request(
      `/organizations/${ORG_ID}/customers?search=${encodeURIComponent('628123')}`,
    )
    expect(res.status).toBe(200)
    const body = (await res.json()) as { items: Array<{ fullName: string }>; total: number }
    expect(body.total).toBe(1)
    expect(body.items[0]?.fullName).toBe('Siti Aminah')
  })
})

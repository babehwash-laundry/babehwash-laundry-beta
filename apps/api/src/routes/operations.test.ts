import type { MeResponseDTO, RoleDTO } from '@babehwash-laundry-beta/shared/auth'
import type { DeliveryTaskDTO } from '@babehwash-laundry-beta/shared/contracts'
import { Hono } from 'hono'
import { beforeEach, describe, expect, it } from 'vitest'
import type { ApiEnv } from '../env'
import {
  createMemoryDeliveriesRepository,
  type MemoryDeliveryOrderSeed,
} from '../repositories/deliveries/memory'
import { mergeRequiredStages } from '../repositories/production/helpers'
import {
  createMemoryProductionRepository,
  type MemoryProductionOrderSeed,
} from '../repositories/production/memory'
import type {
  ProductionLookupResultDTO,
  ProductionQueuePage,
} from '../repositories/production/types'
import { createMemoryAttachmentStorage } from '../storage/r2'
import { createDeliveriesRoutes } from './deliveries'
import { createProductionRoutes } from './production'

const ORG_ID = '11111111-1111-4111-8111-111111111111'
const OUTLET_ID = '22222222-2222-4222-8222-222222222222'
const ORDER_ID = '33333333-3333-4333-8333-333333333333'
const LINE_ID = '44444444-4444-4444-8444-444444444444'
const ITEM_ID = '55555555-5555-4555-8555-555555555555'
const SERVICE_ID = '66666666-6666-4666-8666-666666666666'
const TASK_ID = '77777777-7777-4777-8777-777777777777'
const COURIER_ID = '88888888-8888-4888-8888-888888888888'
const PAY_METHOD_ID = '99999999-9999-4999-8999-999999999999'
const USER_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'

const satuanWorkflow = [
  'input',
  'label',
  'cleaning',
  'spotting',
  'detailing',
  'cuci',
  'kering',
  'setrika',
  'pengemasan',
  'rak_penyimpanan',
] as const

function principalFor(role: RoleDTO): MeResponseDTO {
  return {
    user: {
      id: USER_ID,
      email: 'workshop@babehwash.test',
      fullName: 'Pegawai Workshop',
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

function createTestApp({
  role,
  productionSeed,
  deliveryOrders,
  deliveryTasks,
}: {
  role: RoleDTO
  productionSeed?: MemoryProductionOrderSeed[]
  deliveryOrders?: MemoryDeliveryOrderSeed[]
  deliveryTasks?: Parameters<typeof createMemoryDeliveriesRepository>[0] extends infer T
    ? T extends { tasks?: infer U }
      ? U
      : never
    : never
}) {
  const productionRepository = createMemoryProductionRepository({
    orders: productionSeed,
  })
  const deliveriesRepository = createMemoryDeliveriesRepository({
    orders: deliveryOrders,
    tasks: deliveryTasks,
  })
  const storage = createMemoryAttachmentStorage()

  const app = new Hono<ApiEnv>()
  app.use('/organizations/:organizationId/*', async (c, next) => {
    c.set('principal', principalFor(role))
    c.set('organizationRole', role)
    c.set('getDatabase', () => null)
    c.set('storage', storage)
    await next()
  })

  const organization = new Hono<ApiEnv>()
  organization.route('/', createProductionRoutes({ repository: productionRepository }))
  organization.route('/', createDeliveriesRoutes({ repository: deliveriesRepository, storage }))
  app.route('/organizations/:organizationId', organization)

  return { app, productionRepository, deliveriesRepository, storage }
}

function baseProductionOrder(
  overrides?: Partial<MemoryProductionOrderSeed>,
): MemoryProductionOrderSeed {
  return {
    id: ORDER_ID,
    organizationId: ORG_ID,
    outletId: OUTLET_ID,
    orderNumber: 'BW-CIP-0001',
    qrCodePayload: 'BW|CIP|0001',
    status: 'received',
    customerName: 'Budi Santoso',
    customerWhatsapp: '6281234567890',
    rackCode: null,
    createdAt: '2026-12-02T03:00:00.000Z',
    lines: [
      {
        id: LINE_ID,
        serviceId: SERVICE_ID,
        serviceName: 'Cuci Satuan Premium',
        workflowSteps: [...satuanWorkflow],
        items: [
          {
            id: ITEM_ID,
            orderLineId: LINE_ID,
            itemCatalogId: null,
            name: 'Jaket Kulit',
            sku: 'JK-01',
            photoObjectKey: null,
            notes: null,
          },
        ],
      },
    ],
    ...overrides,
  }
}

function baseDeliveryOrder(overrides?: Partial<MemoryDeliveryOrderSeed>): MemoryDeliveryOrderSeed {
  return {
    id: ORDER_ID,
    organizationId: ORG_ID,
    outletId: OUTLET_ID,
    orderNumber: 'BW-CIP-0001',
    customerName: 'Budi Santoso',
    customerWhatsapp: '6281234567890',
    status: 'ready',
    paymentStatus: 'partial',
    total: 100_000,
    paidAmount: 40_000,
    ...overrides,
  }
}

describe('operations production & deliveries API', () => {
  let productionSeed: MemoryProductionOrderSeed[]
  let deliveryOrders: MemoryDeliveryOrderSeed[]

  beforeEach(() => {
    productionSeed = [baseProductionOrder()]
    deliveryOrders = [baseDeliveryOrder()]
  })

  it('looks up order by QR/order number with item detail and service workflow stages', async () => {
    const { app } = createTestApp({
      role: 'workshop',
      productionSeed,
    })

    const byQr = await app.request(
      `/organizations/${ORG_ID}/production/lookup?qrOrOrderNumber=${encodeURIComponent('BW|CIP|0001')}`,
    )
    expect(byQr.status).toBe(200)
    const qrBody = (await byQr.json()) as ProductionLookupResultDTO
    expect(qrBody.orderNumber).toBe('BW-CIP-0001')
    expect(qrBody.lines[0]?.items[0]?.name).toBe('Jaket Kulit')
    expect(qrBody.requiredStages).toEqual([...satuanWorkflow])
    expect(qrBody.remainingStages).toEqual([...satuanWorkflow])
    expect(qrBody.completedStages).toEqual([])

    const byNumber = await app.request(
      `/organizations/${ORG_ID}/production/lookup?qrOrOrderNumber=BW-CIP-0001&outletId=${OUTLET_ID}`,
    )
    expect(byNumber.status).toBe(200)
    const numberBody = (await byNumber.json()) as ProductionLookupResultDTO
    expect(numberBody.orderId).toBe(ORDER_ID)
    expect(numberBody.requiredStages).toEqual(mergeRequiredStages([[...satuanWorkflow]]))
  })

  it('records rak_penyimpanan rack code, timestamps, and marks order ready', async () => {
    const priorStages = satuanWorkflow.slice(0, -1)
    productionSeed = [
      baseProductionOrder({
        status: 'in_production',
        stageLogs: priorStages.map((stage, index) => ({
          stage,
          completedBy: USER_ID,
          completedByName: 'Pegawai Workshop',
          completedAt: `2026-12-02T04:0${index}:00.000Z`,
        })),
      }),
    ]

    const { app, productionRepository } = createTestApp({
      role: 'workshop',
      productionSeed,
    })

    const missingRack = await app.request(`/organizations/${ORG_ID}/production/stages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        orderId: ORDER_ID,
        stage: 'rak_penyimpanan',
      }),
    })
    expect(missingRack.status).toBe(400)

    const complete = await app.request(`/organizations/${ORG_ID}/production/stages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        orderId: ORDER_ID,
        stage: 'rak_penyimpanan',
        rackCode: 'RACK-A3',
      }),
    })
    expect(complete.status).toBe(200)
    const body = (await complete.json()) as ProductionLookupResultDTO
    expect(body.status).toBe('ready')
    expect(body.rackCode).toBe('RACK-A3')
    expect(body.remainingStages).toEqual([])
    expect(body.stageLogs.at(-1)).toMatchObject({
      stage: 'rak_penyimpanan',
      rackCode: 'RACK-A3',
      completedBy: USER_ID,
    })
    expect(body.stageLogs.at(-1)?.completedAt).toBeTruthy()

    const stored = productionRepository.getOrder(ORDER_ID)
    expect(stored?.status).toBe('ready')
    expect(stored?.rackCode).toBe('RACK-A3')
  })

  it('completes courier delivery with proof photo key and COD payment together', async () => {
    const { app, deliveriesRepository } = createTestApp({
      role: 'courier',
      deliveryOrders,
      deliveryTasks: [
        {
          id: TASK_ID,
          organizationId: ORG_ID,
          outletId: OUTLET_ID,
          orderId: ORDER_ID,
          courierUserId: COURIER_ID,
          taskType: 'delivery',
          status: 'in_progress',
          address: 'Jl. Ir. H. Juanda No. 12',
          codAmount: 60_000,
        },
      ],
    })

    const response = await app.request(`/organizations/${ORG_ID}/deliveries/${TASK_ID}/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: 'completed',
        proofPhotoObjectKey: `${ORG_ID}/${TASK_ID}/proof.webp`,
        codPayment: {
          paymentMethodId: PAY_METHOD_ID,
          amount: 60_000,
          note: 'COD lunas di tempat',
        },
        notes: 'Diterima istri pelanggan',
      }),
    })

    expect(response.status).toBe(200)
    const body = (await response.json()) as DeliveryTaskDTO
    expect(body.status).toBe('completed')
    expect(body.proofPhotoObjectKey).toBe(`${ORG_ID}/${TASK_ID}/proof.webp`)
    expect(body.notes).toBe('Diterima istri pelanggan')
    expect(body.completedAt).toBeTruthy()

    const order = deliveriesRepository.getOrder(ORDER_ID)
    expect(order?.paidAmount).toBe(100_000)
    expect(order?.paymentStatus).toBe('paid')
    expect(order?.status).toBe('completed')

    const payments = deliveriesRepository.listPayments(ORDER_ID)
    expect(payments).toHaveLength(1)
    expect(payments[0]).toMatchObject({
      paymentMethodId: PAY_METHOD_ID,
      amount: 60_000,
      note: 'COD lunas di tempat',
    })
  })

  it('lists production queue and advances delivery status assigned -> in_progress', async () => {
    const { app } = createTestApp({
      role: 'admin',
      productionSeed,
      deliveryOrders,
      deliveryTasks: [
        {
          id: TASK_ID,
          organizationId: ORG_ID,
          outletId: OUTLET_ID,
          orderId: ORDER_ID,
          courierUserId: COURIER_ID,
          taskType: 'delivery',
          status: 'assigned',
        },
      ],
    })

    const queue = await app.request(
      `/organizations/${ORG_ID}/production/queue?outletId=${OUTLET_ID}&page=1&pageSize=20`,
    )
    expect(queue.status).toBe(200)
    const queueBody = (await queue.json()) as ProductionQueuePage
    expect(queueBody.total).toBe(1)
    expect(queueBody.items[0]?.orderNumber).toBe('BW-CIP-0001')
    expect(queueBody.items[0]?.remainingStages).toContain('cleaning')

    const start = await app.request(`/organizations/${ORG_ID}/deliveries/${TASK_ID}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'in_progress' }),
    })
    expect(start.status).toBe(200)
    expect(await start.json()).toMatchObject({ status: 'in_progress' })
  })

  it('forbids courier from creating delivery tasks', async () => {
    const { app } = createTestApp({
      role: 'courier',
      deliveryOrders,
    })

    const response = await app.request(`/organizations/${ORG_ID}/deliveries`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        outletId: OUTLET_ID,
        orderId: ORDER_ID,
        taskType: 'delivery',
        courierUserId: COURIER_ID,
        address: 'Jl. Ir. H. Juanda No. 12',
      }),
    })
    expect(response.status).toBe(403)
  })

  it('forbids cashier from accessing production queue', async () => {
    const { app } = createTestApp({
      role: 'cashier',
      productionSeed,
    })

    const queue = await app.request(
      `/organizations/${ORG_ID}/production/queue?outletId=${OUTLET_ID}&page=1&pageSize=20`,
    )
    expect(queue.status).toBe(403)
  })
})

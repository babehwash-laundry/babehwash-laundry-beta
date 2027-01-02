import {
  CreateOutletInputDTOSchema,
  CreateServiceInputDTOSchema,
  InventoryAdjustmentInputDTOSchema,
  PaginationParamsDTOSchema,
} from '@babehwash-laundry-beta/shared/contracts'
import type { RoleDTO } from '@babehwash-laundry-beta/shared/auth'
import { Hono } from 'hono'
import { PgDialect } from 'drizzle-orm/pg-core'
import { describe, expect, it } from 'vitest'
import type { ApiEnv } from '../env'
import { requireOrganizationRole } from '../middleware/auth'
import { computeAdjustedStockQty } from '../repositories/inventory/mapInventory'
import { mapService } from '../repositories/master/mapMaster'
import { buildServiceListWhere } from '../repositories/master/services'
import { PhotonImage } from '@cf-wasm/photon'
import { prepareAttachmentPayload } from '../storage/webp'
import { createMemoryAttachmentStorage } from '../storage/r2'

const organizationId = '11111111-1111-4111-8111-111111111111'
const outletId = '22222222-2222-4222-8222-222222222222'
const inventoryItemId = '33333333-3333-4333-8333-333333333333'

function makeRoleApp(role: RoleDTO) {
  const app = new Hono<ApiEnv>()
  app.use('*', async (c, next) => {
    c.set('organizationRole', role)
    await next()
  })
  app.use(
    '*',
    requireOrganizationRole(['owner', 'admin'], {
      readOnlyAllowed: true,
      forbiddenMessage: 'Hanya owner/admin yang dapat mengubah data',
    }),
  )
  app.get('/x', (c) => c.json({ ok: true }))
  app.post('/x', (c) => c.json({ ok: true }))
  app.patch('/x', (c) => c.json({ ok: true }))
  return app
}

describe('core-data pagination contracts', () => {
  it('defaults page and pageSize and accepts search', () => {
    const parsed = PaginationParamsDTOSchema.parse({})
    expect(parsed).toEqual({ page: 1, pageSize: 20 })

    const withSearch = PaginationParamsDTOSchema.parse({
      page: '2',
      pageSize: '10',
      search: 'cuci',
    })
    expect(withSearch).toEqual({ page: 2, pageSize: 10, search: 'cuci' })
  })

  it('rejects invalid pageSize above 100', () => {
    const parsed = PaginationParamsDTOSchema.safeParse({ pageSize: '101' })
    expect(parsed.success).toBe(false)
  })
})

describe('core-data RBAC (owner/admin write, staff read)', () => {
  it('allows GET for operational roles and forbids write', async () => {
    for (const role of ['cashier', 'workshop', 'courier', 'viewer'] as const) {
      const app = makeRoleApp(role)
      expect((await app.request('/x')).status).toBe(200)
      expect((await app.request('/x', { method: 'POST' })).status).toBe(403)
      expect((await app.request('/x', { method: 'PATCH' })).status).toBe(403)
    }
  })

  it('allows write for owner and admin', async () => {
    for (const role of ['owner', 'admin'] as const) {
      const app = makeRoleApp(role)
      expect((await app.request('/x', { method: 'POST' })).status).toBe(200)
      expect((await app.request('/x', { method: 'PATCH' })).status).toBe(200)
    }
  })
})

describe('inventory stock adjustment calculation', () => {
  it('adds stock for restock/manual_adjust positive quantities', () => {
    expect(computeAdjustedStockQty({ currentStockQty: 10, quantity: 5 })).toBe(15)
    expect(computeAdjustedStockQty({ currentStockQty: 10, quantity: -3 })).toBe(7)
  })

  it('rejects adjustments that would drive stock below zero', () => {
    expect(() => computeAdjustedStockQty({ currentStockQty: 2, quantity: -3 })).toThrow(
      /tidak mencukupi/i,
    )
  })

  it('validates InventoryAdjustmentInputDTOSchema movement types and non-zero quantity', () => {
    const valid = InventoryAdjustmentInputDTOSchema.safeParse({
      inventoryItemId,
      movementType: 'restock',
      quantity: 4,
      note: 'isi ulang',
    })
    expect(valid.success).toBe(true)

    const zeroQty = InventoryAdjustmentInputDTOSchema.safeParse({
      inventoryItemId,
      movementType: 'manual_adjust',
      quantity: 0,
    })
    expect(zeroQty.success).toBe(false)

    const orderUsage = InventoryAdjustmentInputDTOSchema.safeParse({
      inventoryItemId,
      movementType: 'order_usage',
      quantity: -1,
    })
    expect(orderUsage.success).toBe(false)
  })
})

describe('core-data create payload contracts', () => {
  it('accepts a valid outlet create body', () => {
    const parsed = CreateOutletInputDTOSchema.safeParse({
      name: 'Babehwash Senopati',
      code: 'SNP',
      taxRateBps: 1100,
      serviceFee: 2000,
    })
    expect(parsed.success).toBe(true)
  })

  it('requires workflowSteps for services', () => {
    const missingSteps = CreateServiceInputDTOSchema.safeParse({
      name: 'Cuci Lipat',
      code: 'CL',
      pricingUnit: 'kg',
      unitPrice: 8000,
      workflowSteps: [],
    })
    expect(missingSteps.success).toBe(false)

    const valid = CreateServiceInputDTOSchema.safeParse({
      outletId,
      name: 'Cuci Lipat',
      code: 'CL',
      pricingUnit: 'kg',
      unitPrice: 8000,
      workflowSteps: ['cuci', 'kering', 'lipat'],
      termsAndConditions: 'Minimal order 3 kg.',
    })
    expect(valid.success).toBe(true)

    const cleared = CreateServiceInputDTOSchema.safeParse({
      outletId,
      name: 'Cuci Lipat',
      code: 'CL',
      pricingUnit: 'kg',
      unitPrice: 8000,
      workflowSteps: ['cuci', 'kering', 'lipat'],
      termsAndConditions: null,
    })
    expect(cleared.success).toBe(true)

    const tooLong = CreateServiceInputDTOSchema.safeParse({
      outletId,
      name: 'Cuci Lipat',
      code: 'CL',
      pricingUnit: 'kg',
      unitPrice: 8000,
      workflowSteps: ['cuci', 'kering', 'lipat'],
      termsAndConditions: 'a'.repeat(4001),
    })
    expect(tooLong.success).toBe(false)
  })

  it('maps termsAndConditions on service rows with null fallback', () => {
    const now = new Date('2026-03-01T00:00:00.000Z')
    const baseRow = {
      id: inventoryItemId,
      organizationId,
      outletId,
      name: 'Cuci Lipat',
      code: 'CL',
      pricingUnit: 'kg' as const,
      unitPrice: 8000,
      workflowSteps: ['cuci', 'lipat'],
      estimatedHours: 24,
      termsAndConditions: 'Pengambilan maks. 30 hari.',
      isActive: true,
      createdBy: null,
      updatedBy: null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    }

    expect(mapService(baseRow).termsAndConditions).toBe('Pengambilan maks. 30 hari.')
    expect(mapService({ ...baseRow, termsAndConditions: null }).termsAndConditions).toBeNull()
  })
})

describe('outlet logo WebP pipeline', () => {
  it('converts PNG upload bytes to WebP for R2 storage', async () => {
    const rgba = new Uint8Array(4 * 4 * 4)
    for (let i = 0; i < 16; i += 1) {
      rgba[i * 4] = 20
      rgba[i * 4 + 1] = 40
      rgba[i * 4 + 2] = 60
      rgba[i * 4 + 3] = 255
    }
    const image = new PhotonImage(rgba, 4, 4)
    let png: Uint8Array
    try {
      png = new Uint8Array(image.get_bytes())
    } finally {
      image.free()
    }

    const prepared = await prepareAttachmentPayload({
      fileName: 'outlet-logo.png',
      bytes: png,
      declaredMimeType: 'image/png',
    })
    expect(prepared.mimeType).toBe('image/webp')
    expect(prepared.fileName.endsWith('.webp')).toBe(true)
    expect(String.fromCharCode(...prepared.bytes.slice(0, 4))).toBe('RIFF')
    expect(String.fromCharCode(...prepared.bytes.slice(8, 12))).toBe('WEBP')

    const storage = createMemoryAttachmentStorage()
    const objectKey = `logos/${organizationId}/${outletId}/${crypto.randomUUID()}.webp`
    await storage.put(objectKey, prepared.bytes, { contentType: 'image/webp' })
    const stored = await storage.get(objectKey)
    expect(stored?.contentType).toBe('image/webp')
    expect(stored?.size).toBe(prepared.sizeBytes)
  })
})

describe('service list outlet filter', () => {
  const dialect = new PgDialect()

  it('includes global services (outlet_id IS NULL) when filtering by outletId', () => {
    const where = buildServiceListWhere({ organizationId, outletId })
    const query = dialect.sqlToQuery(where!)
    expect(query.sql).toContain('"services"."organization_id" = $1')
    expect(query.sql).toContain('"services"."deleted_at" is null')
    expect(query.sql).toContain('("services"."outlet_id" = $2 or "services"."outlet_id" is null)')
    expect(query.params).toEqual([organizationId, outletId])
  })

  it('omits outlet predicate when listing all organization services', () => {
    const where = buildServiceListWhere({ organizationId })
    const query = dialect.sqlToQuery(where!)
    expect(query.sql).not.toContain('"services"."outlet_id"')
    expect(query.params).toEqual([organizationId])
  })

  it('combines search filter with outlet and global service predicate', () => {
    const where = buildServiceListWhere({ organizationId, outletId, search: 'express' })
    const query = dialect.sqlToQuery(where!)
    expect(query.sql).toContain('("services"."outlet_id" = $2 or "services"."outlet_id" is null)')
    expect(query.sql).toContain('ilike')
    expect(query.params).toEqual([organizationId, outletId, '%express%', '%express%'])
  })
})

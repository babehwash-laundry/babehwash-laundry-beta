/**
 * Local/staging seed fixtures for Babehwash Laundry MVP.
 * Run against an empty org only after migrations are applied.
 *
 * Usage (illustrative): bun run --cwd apps/api src/db/seed.ts
 */
import { randomUUID } from 'node:crypto'

const ORG_ID = 'a1000000-0000-4000-8000-000000000001'
const OUTLET_ID = 'a1000000-0000-4000-8000-000000000010'
const SERVICE_KILO_ID = 'a1000000-0000-4000-8000-000000000020'
const SERVICE_SATUAN_ID = 'a1000000-0000-4000-8000-000000000021'
const PERFUME_ID = 'a1000000-0000-4000-8000-000000000030'
const ITEM_KAOS_ID = 'a1000000-0000-4000-8000-000000000040'
const ITEM_CELANA_ID = 'a1000000-0000-4000-8000-000000000041'
const INV_DETERGEN_ID = 'a1000000-0000-4000-8000-000000000050'
const INV_PARFUM_ID = 'a1000000-0000-4000-8000-000000000051'
const PAY_CASH_ID = 'a1000000-0000-4000-8000-000000000060'
const PAY_TRANSFER_ID = 'a1000000-0000-4000-8000-000000000061'
const PAY_QRIS_ID = 'a1000000-0000-4000-8000-000000000062'
const VOUCHER_ID = 'a1000000-0000-4000-8000-000000000070'

const kiloWorkflow = [
  'input',
  'label',
  'sortir',
  'cuci',
  'kering',
  'setrika',
  'lipat',
  'pengemasan',
  'rak_penyimpanan',
]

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
]

export const laundrySeed = {
  organization: {
    id: ORG_ID,
    name: 'Babehwash Laundry',
    currency: 'IDR',
    currencyScale: 0,
  },
  outlet: {
    id: OUTLET_ID,
    organizationId: ORG_ID,
    name: 'Babehwash Ciputat',
    code: 'CIPUTAT',
    address: 'Jl. Ir. H. Juanda No. 12, Ciputat, Tangerang Selatan',
    phone: '0217901234',
    whatsappNumber: '6281234567890',
    taxRateBps: 0,
    serviceFee: 0,
    isActive: true,
  },
  services: [
    {
      id: SERVICE_KILO_ID,
      organizationId: ORG_ID,
      outletId: OUTLET_ID,
      name: 'Cuci Kiloan Reguler',
      code: 'KILO-REG',
      pricingUnit: 'kg' as const,
      unitPrice: 8000,
      workflowSteps: kiloWorkflow,
      estimatedHours: 48,
      termsAndConditions:
        'Minimal order 3 kg. Barang luntur di luar tanggung jawab outlet jika tidak diinformasikan saat penerimaan. Pengambilan maksimal 30 hari setelah selesai.',
      isActive: true,
    },
    {
      id: SERVICE_SATUAN_ID,
      organizationId: ORG_ID,
      outletId: OUTLET_ID,
      name: 'Cuci Satuan Premium',
      code: 'SAT-PREM',
      pricingUnit: 'piece' as const,
      unitPrice: 25000,
      workflowSteps: satuanWorkflow,
      estimatedHours: 72,
      termsAndConditions:
        'Perlakuan khusus menyesuaikan label perawatan pabrikan. Noda lama atau membandel tidak dijamin hilang 100%. Klaim kerusakan maksimal 1x24 jam setelah diterima.',
      isActive: true,
    },
  ],
  perfume: {
    id: PERFUME_ID,
    organizationId: ORG_ID,
    name: 'Fresh Ocean',
    code: 'OCEAN',
    extraPrice: 3000,
    isActive: true,
  },
  itemCatalog: [
    {
      id: ITEM_KAOS_ID,
      organizationId: ORG_ID,
      name: 'Kaos / T-Shirt',
      sku: 'ITM-KAOS',
      category: 'Atasan',
      isActive: true,
    },
    {
      id: ITEM_CELANA_ID,
      organizationId: ORG_ID,
      name: 'Celana Panjang',
      sku: 'ITM-CELANA',
      category: 'Bawahan',
      isActive: true,
    },
  ],
  inventoryItems: [
    {
      id: INV_DETERGEN_ID,
      organizationId: ORG_ID,
      outletId: OUTLET_ID,
      name: 'Detergen Cair',
      sku: 'INV-DET',
      unit: 'ml',
      stockQty: 10000,
      minStockQty: 1000,
      isActive: true,
    },
    {
      id: INV_PARFUM_ID,
      organizationId: ORG_ID,
      outletId: OUTLET_ID,
      name: 'Parfum Laundry',
      sku: 'INV-PRF',
      unit: 'ml',
      stockQty: 5000,
      minStockQty: 500,
      isActive: true,
    },
  ],
  serviceInventoryUsages: [
    {
      id: randomUUID(),
      serviceId: SERVICE_KILO_ID,
      inventoryItemId: INV_DETERGEN_ID,
      qtyPerUnit: 15,
    },
    {
      id: randomUUID(),
      serviceId: SERVICE_KILO_ID,
      inventoryItemId: INV_PARFUM_ID,
      qtyPerUnit: 5,
    },
    {
      id: randomUUID(),
      serviceId: SERVICE_SATUAN_ID,
      inventoryItemId: INV_DETERGEN_ID,
      qtyPerUnit: 25,
    },
    {
      id: randomUUID(),
      serviceId: SERVICE_SATUAN_ID,
      inventoryItemId: INV_PARFUM_ID,
      qtyPerUnit: 8,
    },
  ],
  paymentMethods: [
    {
      id: PAY_CASH_ID,
      organizationId: ORG_ID,
      name: 'Cash',
      code: 'CASH',
      isActive: true,
    },
    {
      id: PAY_TRANSFER_ID,
      organizationId: ORG_ID,
      name: 'Transfer Bank',
      code: 'TRANSFER',
      isActive: true,
    },
    {
      id: PAY_QRIS_ID,
      organizationId: ORG_ID,
      name: 'QRIS',
      code: 'QRIS',
      isActive: true,
    },
  ],
  voucher: {
    id: VOUCHER_ID,
    organizationId: ORG_ID,
    code: 'WELCOME10',
    name: 'Diskon Member Baru 10%',
    voucherType: 'percent' as const,
    value: 10,
    minOrderAmount: 50000,
    maxDiscountAmount: 20000,
    isActive: true,
  },
}

console.log('Babehwash Laundry seed fixtures ready.')
console.log(JSON.stringify(laundrySeed, null, 2))

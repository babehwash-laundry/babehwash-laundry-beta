import { AUDIT_ENTITY_TYPE_LIST } from '@babehwash-laundry-beta/shared/contracts'
import { describe, expect, it } from 'vitest'
import { auditActionLabel, auditEntityTypeLabel } from './audit-logs'

describe('audit-logs helpers', () => {
  it('maps audit actions to Indonesian labels', () => {
    expect(auditActionLabel('create')).toBe('Buat')
    expect(auditActionLabel('update')).toBe('Ubah')
    expect(auditActionLabel('delete')).toBe('Hapus')
  })

  it('maps all audit entity types to Indonesian labels', () => {
    expect(auditEntityTypeLabel('member')).toBe('Pengguna')
    expect(auditEntityTypeLabel('user_profile')).toBe('Profil pengguna')
    expect(auditEntityTypeLabel('organization')).toBe('Organisasi')
    expect(auditEntityTypeLabel('outlet')).toBe('Outlet')
    expect(auditEntityTypeLabel('service')).toBe('Layanan')
    expect(auditEntityTypeLabel('perfume')).toBe('Parfum')
    expect(auditEntityTypeLabel('item_catalog')).toBe('Katalog item')
    expect(auditEntityTypeLabel('payment_method')).toBe('Metode bayar')
    expect(auditEntityTypeLabel('voucher')).toBe('Voucher')
    expect(auditEntityTypeLabel('inventory_item')).toBe('Bahan inventori')
    expect(auditEntityTypeLabel('service_inventory_usage')).toBe('Resep bahan')
    expect(auditEntityTypeLabel('customer')).toBe('Pelanggan')
    expect(auditEntityTypeLabel('order')).toBe('Order')
    expect(auditEntityTypeLabel('production_stage')).toBe('Tahap produksi')
    expect(auditEntityTypeLabel('delivery_task')).toBe('Tugas kurir')
    expect(auditEntityTypeLabel('notification_log')).toBe('Log notifikasi')

    for (const entityType of AUDIT_ENTITY_TYPE_LIST) {
      expect(auditEntityTypeLabel(entityType)).toBeTruthy()
    }
  })
})

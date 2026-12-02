import { describe, expect, it } from 'vitest'
import { auditActionLabel, auditEntityTypeLabel } from './audit-logs'

describe('audit-logs helpers', () => {
  it('maps audit actions to Indonesian labels', () => {
    expect(auditActionLabel('create')).toBe('Buat')
    expect(auditActionLabel('update')).toBe('Ubah')
    expect(auditActionLabel('delete')).toBe('Hapus')
  })

  it('maps core audit entity types to Indonesian labels', () => {
    expect(auditEntityTypeLabel('member')).toBe('Pengguna')
    expect(auditEntityTypeLabel('user_profile')).toBe('Profil pengguna')
    expect(auditEntityTypeLabel('organization')).toBe('Organisasi')
  })
})

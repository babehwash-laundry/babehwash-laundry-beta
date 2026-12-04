import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  createMember,
  MembersApiError,
  updateMember,
  validateMemberCreate,
  validateMemberUpdate,
} from './members'
import { sessionStore } from '@/stores/session'

describe('validateMemberCreate', () => {
  it('trims fullName and email and accepts owner, admin, and viewer', () => {
    const result = validateMemberCreate({
      fullName: '  Budi Santoso ',
      email: '  Budi@example.com ',
      password: 'password123',
      role: 'admin',
    })
    expect(result).toEqual({
      ok: true,
      value: {
        fullName: 'Budi Santoso',
        email: 'Budi@example.com',
        password: 'password123',
        role: 'admin',
      },
    })
  })

  it('defaults blank fullName to email prefix without domain and rejects invalid email or short password', () => {
    const defaulted = validateMemberCreate({
      fullName: '   ',
      email: '  Budi.Santoso@example.com ',
      password: 'password123',
      role: 'viewer',
    })
    expect(defaulted).toEqual({
      ok: true,
      value: {
        fullName: 'Budi.Santoso',
        email: 'Budi.Santoso@example.com',
        password: 'password123',
        role: 'viewer',
      },
    })

    const invalid = validateMemberCreate({
      fullName: 'a'.repeat(121),
      email: 'bukan-email',
      password: '123',
      role: 'viewer',
    })
    expect(invalid.ok).toBe(false)
    if (!invalid.ok) {
      expect(invalid.errors.fullName).toBe('Nama lengkap maksimal 120 karakter')
      expect(invalid.errors.email).toBe('Masukkan email yang valid')
      expect(invalid.errors.password).toBe('Kata sandi minimal 8 karakter')
    }
  })
})

describe('validateMemberUpdate', () => {
  const initial = {
    fullName: 'Budi Santoso',
    email: 'budi@example.com',
    role: 'admin' as const,
  }

  it('returns form error when nothing changed and password is empty', () => {
    const result = validateMemberUpdate(
      { fullName: 'Budi Santoso', email: 'BUDI@example.com', password: '', role: 'admin' },
      initial,
    )
    expect(result).toEqual({
      ok: false,
      errors: { form: 'Tidak ada perubahan untuk disimpan' },
    })
  })

  it('omits password when blank and emits only changed fields', () => {
    const result = validateMemberUpdate(
      { fullName: '  Budi Baru  ', email: 'budi@example.com', password: '', role: 'viewer' },
      initial,
    )
    expect(result).toEqual({
      ok: true,
      value: { fullName: 'Budi Baru', role: 'viewer' },
    })
  })

  it('validates new password when provided', () => {
    const tooShort = validateMemberUpdate(
      { fullName: 'Budi Santoso', email: 'budi@example.com', password: 'abc', role: 'admin' },
      initial,
    )
    expect(tooShort.ok).toBe(false)
    if (!tooShort.ok) expect(tooShort.errors.password).toBe('Kata sandi minimal 8 karakter')

    const valid = validateMemberUpdate(
      {
        fullName: 'Budi Santoso',
        email: 'budi@example.com',
        password: 'newpassword1',
        role: 'admin',
      },
      initial,
    )
    expect(valid).toEqual({ ok: true, value: { password: 'newpassword1' } })
  })
})

describe('members API client', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    sessionStore.current.set(null)
  })

  it('sends createMember and updateMember payloads and surfaces MembersApiError', async () => {
    const orgId = '10000000-0000-4000-8000-000000000001'
    const memberId = '10000000-0000-4000-8000-000000000091'
    const userId = '10000000-0000-4000-8000-000000000002'
    sessionStore.current.set({
      email: 'owner@example.com',
      expiresAt: null,
      organizationId: orgId,
    })

    const memberPayload = {
      id: memberId,
      organizationId: orgId,
      userId,
      email: 'budi@example.com',
      fullName: 'Budi Santoso',
      role: 'admin',
      outletId: null,
      avatarPreset: 'preset-01',
      hasCustomAvatar: false,
      avatarUrl: '/avatars/preset-01.webp',
    }

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify(memberPayload), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ...memberPayload, role: 'viewer' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ error: { code: 'conflict', message: 'Email sudah terdaftar' } }),
          {
            status: 409,
            headers: { 'Content-Type': 'application/json' },
          },
        ),
      )

    const created = await createMember(
      {
        fullName: 'Budi Santoso',
        email: 'budi@example.com',
        password: 'password123',
        role: 'admin',
      },
      orgId,
    )
    expect(created.email).toBe('budi@example.com')

    const updated = await updateMember(memberId, { role: 'viewer' }, orgId)
    expect(updated.role).toBe('viewer')

    await expect(updateMember(memberId, { email: 'dup@example.com' }, orgId)).rejects.toMatchObject(
      {
        name: 'MembersApiError',
        status: 409,
        code: 'conflict',
        message: 'Email sudah terdaftar',
      } satisfies Partial<MembersApiError>,
    )

    expect(fetchSpy).toHaveBeenCalledTimes(3)
  })
})

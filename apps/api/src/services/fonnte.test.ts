import { describe, expect, it, vi } from 'vitest'
import {
  FONNTE_SEND_URL,
  createFonnteClient,
  formatReceiptMessage,
  normalizeWhatsAppNumber,
  FonnteError,
} from './fonnte'

describe('normalizeWhatsAppNumber', () => {
  it('normalizes 08… to 628…', () => {
    expect(normalizeWhatsAppNumber('081234567890')).toBe('6281234567890')
  })

  it('normalizes +628… to 628…', () => {
    expect(normalizeWhatsAppNumber('+62 812-3456-7890')).toBe('6281234567890')
  })

  it('keeps 628… unchanged', () => {
    expect(normalizeWhatsAppNumber('6281234567890')).toBe('6281234567890')
  })

  it('prefixes bare 8… with 62', () => {
    expect(normalizeWhatsAppNumber('81234567890')).toBe('6281234567890')
  })

  it('rejects empty or invalid numbers', () => {
    expect(() => normalizeWhatsAppNumber('')).toThrow(FonnteError)
    expect(() => normalizeWhatsAppNumber('abc')).toThrow(/tidak valid/)
  })
})

describe('formatReceiptMessage', () => {
  it('includes outlet, order, totals, estimate, and nota link', () => {
    const message = formatReceiptMessage({
      outletName: 'Babehwash Sudirman',
      orderNumber: 'BW-001',
      customerName: 'Budi',
      lines: [
        { serviceName: 'Cuci Lipat', quantity: 2, pricingUnit: 'kg', lineTotal: 20_000 },
        { serviceName: 'Dry Clean', quantity: 1, pricingUnit: 'piece', lineTotal: 35_000 },
      ],
      total: 55_000,
      paidAmount: 20_000,
      estimatedReadyAt: '4 Des 2026, 18:00',
      publicToken: 'tok-abc',
      webOrigin: 'https://app.example.com',
    })

    expect(message).toContain('Babehwash Sudirman')
    expect(message).toContain('BW-001')
    expect(message).toContain('Cuci Lipat')
    expect(message).toContain('Sisa bayar')
    expect(message).toContain('Estimasi selesai: 4 Des 2026, 18:00')
    expect(message).toContain('https://app.example.com/nota/tok-abc')
  })

  it('omits estimate when missing and uses relative nota path without origin', () => {
    const message = formatReceiptMessage({
      outletName: 'Outlet A',
      orderNumber: 'BW-002',
      customerName: 'Siti',
      lines: [],
      total: 10_000,
      paidAmount: 10_000,
      publicToken: 'tok-xyz',
    })
    expect(message).not.toContain('Estimasi selesai')
    expect(message).toContain('/nota/tok-xyz')
  })
})

describe('createFonnteClient', () => {
  it('throws structured error when token is missing', async () => {
    const fetchMock = vi.fn()
    const client = createFonnteClient({ token: '  ', fetch: fetchMock as unknown as typeof fetch })
    await expect(client.send({ target: '081234567890', message: 'hi' })).rejects.toMatchObject({
      code: 'fonnte_not_configured',
    })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('posts FormData payload to Fonnte with Authorization token', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            status: true,
            detail: 'success! message in queue',
            id: ['1'],
            target: ['6281234567890'],
          }),
          { status: 200 },
        ),
    )
    const client = createFonnteClient({
      token: 'device-token',
      fetch: fetchMock as unknown as typeof fetch,
    })

    const result = await client.send({
      target: '081234567890',
      message: 'Nota laundry',
    })

    expect(result.ok).toBe(true)
    expect(result.status).toBe('sent')
    expect(result.target).toBe('6281234567890')

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(FONNTE_SEND_URL)
    expect((init.headers as Record<string, string>).Authorization).toBe('device-token')
    expect(init.method).toBe('POST')
    expect(init.body).toBeInstanceOf(FormData)
    const form = init.body as FormData
    expect(form.get('target')).toBe('6281234567890')
    expect(form.get('message')).toBe('Nota laundry')
    expect(form.get('countryCode')).toBe('62')
  })

  it('maps provider failure to failed status without throwing', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ status: false, reason: 'token invalid' }), { status: 200 }),
    )
    const client = createFonnteClient({
      token: 'bad',
      fetch: fetchMock as unknown as typeof fetch,
    })
    const result = await client.send({ target: '6281234567890', message: 'x' })
    expect(result.ok).toBe(false)
    expect(result.status).toBe('failed')
    expect(result.providerResponse.reason).toBe('token invalid')
  })

  it('throws provider error on network failure', async () => {
    const fetchMock = vi.fn(async () => {
      throw new Error('offline')
    })
    const client = createFonnteClient({
      token: 'k',
      fetch: fetchMock as unknown as typeof fetch,
    })
    await expect(client.send({ target: '6281234567890', message: 'x' })).rejects.toMatchObject({
      code: 'fonnte_provider_error',
    })
  })
})

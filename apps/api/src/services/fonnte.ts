import type { NotificationStatusDTO } from '@babehwash-laundry-beta/shared/contracts'

export const FONNTE_SEND_URL = 'https://api.fonnte.com/send'

export type FonnteEnv = {
  FONNTE_TOKEN?: string
  WEB_ORIGIN?: string
}

export type ReceiptLineSummary = {
  serviceName: string
  quantity: number
  pricingUnit: string
  lineTotal: number
  termsAndConditions?: string | null
}

export type ReceiptMessageInput = {
  outletName: string
  orderNumber: string
  customerName: string
  lines: ReceiptLineSummary[]
  total: number
  paidAmount: number
  /** Optional human-readable readiness estimate (Asia/Jakarta). */
  estimatedReadyAt?: string | null
  publicToken: string
  /** Absolute web origin for `/nota/$token` links. Falls back to relative path. */
  webOrigin?: string | null
}

export type FonnteSendInput = {
  target: string
  message: string
}

export type FonnteSendResult = {
  ok: boolean
  status: Extract<NotificationStatusDTO, 'sent' | 'failed'>
  providerResponse: Record<string, unknown>
  target: string
  message: string
}

export class FonnteError extends Error {
  constructor(
    readonly code: 'fonnte_not_configured' | 'fonnte_provider_error' | 'fonnte_invalid_target',
    message: string,
    readonly providerResponse?: Record<string, unknown>,
  ) {
    super(message)
    this.name = 'FonnteError'
  }
}

/** Strips separators and normalizes Indonesian WhatsApp numbers to `62…` form. */
export function normalizeWhatsAppNumber(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) {
    throw new FonnteError('fonnte_invalid_target', 'Nomor WhatsApp wajib diisi')
  }

  let digits = trimmed.replace(/[^\d+]/g, '')
  if (digits.startsWith('+')) {
    digits = digits.slice(1)
  }
  digits = digits.replace(/\D/g, '')

  if (digits.startsWith('62')) {
    return digits
  }
  if (digits.startsWith('0')) {
    return `62${digits.slice(1)}`
  }
  if (digits.startsWith('8')) {
    return `62${digits}`
  }

  throw new FonnteError(
    'fonnte_invalid_target',
    'Nomor WhatsApp tidak valid. Gunakan format 08…, +628…, atau 628…',
  )
}

function formatIdr(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount)
}

function formatQuantity(quantity: number, pricingUnit: string): string {
  const unitLabel =
    pricingUnit === 'kg'
      ? 'kg'
      : pricingUnit === 'piece'
        ? 'pcs'
        : pricingUnit === 'flat'
          ? ''
          : pricingUnit
  const qty = Number.isInteger(quantity)
    ? String(quantity)
    : quantity.toFixed(2).replace(/\.?0+$/, '')
  return unitLabel ? `${qty} ${unitLabel}` : qty
}

function resolveNotaUrl(publicToken: string, webOrigin?: string | null): string {
  const path = `/nota/${publicToken}`
  const origin = webOrigin?.split(',')[0]?.trim()
  if (!origin) return path
  return `${origin.replace(/\/$/, '')}${path}`
}

/** Builds a concise Indonesian laundry receipt message for WhatsApp. */
export function formatReceiptMessage(input: ReceiptMessageInput): string {
  const remaining = Math.max(0, input.total - input.paidAmount)
  const lineList =
    input.lines.length > 0
      ? input.lines
          .map(
            (line) =>
              `• ${line.serviceName} (${formatQuantity(line.quantity, line.pricingUnit)}) — ${formatIdr(line.lineTotal)}`,
          )
          .join('\n')
      : '• (tanpa rincian layanan)'

  const parts = [
    `*Babehwash Laundry* — ${input.outletName}`,
    `Halo ${input.customerName},`,
    `Nota order *${input.orderNumber}* sudah siap.`,
    '',
    'Rincian:',
    lineList,
    '',
    `Total: ${formatIdr(input.total)}`,
    `Dibayar: ${formatIdr(input.paidAmount)}`,
    `Sisa bayar: ${formatIdr(remaining)}`,
  ]

  if (input.estimatedReadyAt?.trim()) {
    parts.push(`Estimasi selesai: ${input.estimatedReadyAt.trim()}`)
  }

  parts.push('', `Lihat nota digital: ${resolveNotaUrl(input.publicToken, input.webOrigin)}`)
  return parts.join('\n')
}

function summarizeProviderBody(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as Record<string, unknown>
  }
  return { raw }
}

export type FonnteClient = {
  send(input: FonnteSendInput): Promise<FonnteSendResult>
}

export function createFonnteClient(options: {
  token?: string | null
  fetch?: typeof fetch
}): FonnteClient {
  const token = options.token?.trim() ?? ''
  const doFetch = options.fetch ?? fetch

  return {
    async send({ target, message }) {
      if (!token) {
        throw new FonnteError(
          'fonnte_not_configured',
          'FONNTE_TOKEN belum dikonfigurasi. Pengiriman WhatsApp tidak tersedia.',
        )
      }

      const normalizedTarget = normalizeWhatsAppNumber(target)
      const body = new FormData()
      body.append('target', normalizedTarget)
      body.append('message', message)
      body.append('countryCode', '62')

      let response: Response
      try {
        response = await doFetch(FONNTE_SEND_URL, {
          method: 'POST',
          headers: {
            Authorization: token,
          },
          body,
        })
      } catch (error) {
        const detail = error instanceof Error ? error.message : 'network_error'
        throw new FonnteError('fonnte_provider_error', `Gagal menghubungi Fonnte: ${detail}`, {
          error: detail,
        })
      }

      const rawText = await response.text()
      let parsed: unknown = rawText
      try {
        parsed = rawText ? JSON.parse(rawText) : {}
      } catch {
        parsed = { raw: rawText }
      }
      const providerResponse: Record<string, unknown> = {
        httpStatus: response.status,
        ...summarizeProviderBody(parsed),
      }

      const statusFlag =
        typeof providerResponse.status === 'boolean'
          ? providerResponse.status
          : typeof providerResponse.Status === 'boolean'
            ? providerResponse.Status
            : response.ok

      if (!response.ok || !statusFlag) {
        return {
          ok: false,
          status: 'failed',
          providerResponse,
          target: normalizedTarget,
          message,
        }
      }

      return {
        ok: true,
        status: 'sent',
        providerResponse,
        target: normalizedTarget,
        message,
      }
    },
  }
}

export function createFonnteClientFromEnv(env: FonnteEnv, fetchImpl?: typeof fetch): FonnteClient {
  return createFonnteClient({ token: env.FONNTE_TOKEN, fetch: fetchImpl })
}

/** Convenience helper used by routes: normalize, send, and map provider outcome. */
export async function sendWhatsAppMessage(options: {
  client: FonnteClient
  target: string
  message: string
}): Promise<FonnteSendResult> {
  try {
    return await options.client.send({
      target: options.target,
      message: options.message,
    })
  } catch (error) {
    if (error instanceof FonnteError && error.code === 'fonnte_not_configured') {
      throw error
    }
    if (error instanceof FonnteError && error.code === 'fonnte_invalid_target') {
      throw error
    }
    if (error instanceof FonnteError) {
      return {
        ok: false,
        status: 'failed',
        providerResponse: error.providerResponse ?? { error: error.message },
        target: options.target,
        message: options.message,
      }
    }
    throw error
  }
}

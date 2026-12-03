export function jakartaDateStamp(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)
  const year = parts.find((part) => part.type === 'year')?.value ?? '1970'
  const month = parts.find((part) => part.type === 'month')?.value ?? '01'
  const day = parts.find((part) => part.type === 'day')?.value ?? '01'
  return `${year}${month}${day}`
}

export function generateOrderNumber(input: {
  outletCode: string
  now?: Date
  sequence?: number
}): string {
  const code =
    input.outletCode
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 8) || 'OUT'
  const stamp = jakartaDateStamp(input.now)
  const seq =
    input.sequence != null
      ? String(input.sequence).padStart(4, '0')
      : Math.floor(Math.random() * 10_000)
          .toString()
          .padStart(4, '0')
  return `${code}-${stamp}-${seq}`
}

export function generatePublicToken(): string {
  return crypto.randomUUID().replace(/-/g, '')
}

/** Workshop QR payload uses the human-readable order number for scan/lookup. */
export function buildQrCodePayload(orderNumber: string): string {
  return orderNumber
}

export function buildItemSku(input: {
  orderNumber: string
  lineIndex: number
  itemIndex: number
}): string {
  return `${input.orderNumber}-L${input.lineIndex + 1}-I${input.itemIndex + 1}`
}

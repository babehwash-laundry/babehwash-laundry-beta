import { charsPerLine, formatProductionLabelText, formatReceiptText } from './format-receipt'
import type { ProductionLabelData, ReceiptPrintData, ThermalPaperWidth } from './types'

const ESC = 0x1b
const GS = 0x1d
const LF = 0x0a

function concatBytes(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0)
  const out = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    out.set(chunk, offset)
    offset += chunk.length
  }
  return out
}

function bytes(...values: number[]): Uint8Array {
  return Uint8Array.from(values)
}

/** Encode text as ESC/POS CP437-safe Latin subset (ASCII + LF). */
function encodeText(text: string): Uint8Array {
  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
  const out = new Uint8Array(normalized.length)
  for (let i = 0; i < normalized.length; i += 1) {
    const code = normalized.charCodeAt(i)
    out[i] = code === 0x0a ? LF : code < 0x20 || code > 0x7e ? 0x3f : code
  }
  return out
}

function initPrinter(): Uint8Array {
  return bytes(ESC, 0x40)
}

function align(mode: 0 | 1 | 2): Uint8Array {
  return bytes(ESC, 0x61, mode)
}

function bold(enabled: boolean): Uint8Array {
  return bytes(ESC, 0x45, enabled ? 1 : 0)
}

function feedLines(count: number): Uint8Array {
  const safe = Math.max(0, Math.min(12, Math.floor(count)))
  return bytes(ESC, 0x64, safe)
}

function partialCut(): Uint8Array {
  return bytes(GS, 0x56, 0x00)
}

/**
 * Epson-compatible QR store + print (model 2, size 4–8 by paper width).
 * Many BLE ESC/POS printers accept this sequence.
 */
function encodeQrCommand(payload: string, moduleSize: number): Uint8Array {
  const data = encodeText(payload)
  const storeLen = data.length + 3
  const pL = storeLen & 0xff
  const pH = (storeLen >> 8) & 0xff
  const size = Math.max(3, Math.min(8, moduleSize))

  return concatBytes([
    // Select model 2
    bytes(GS, 0x28, 0x6b, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00),
    // Module size
    bytes(GS, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x43, size),
    // Error correction M (49)
    bytes(GS, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x45, 0x31),
    // Store data
    concatBytes([bytes(GS, 0x28, 0x6b, pL, pH, 0x31, 0x50, 0x30), data]),
    // Print
    bytes(GS, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x51, 0x30),
  ])
}

function textBlock(text: string): Uint8Array {
  const withNewline = text.endsWith('\n') ? text : `${text}\n`
  return encodeText(withNewline)
}

/** Build ESC/POS receipt bytes for 58mm or 80mm thermal printers. */
export function encodeReceiptEscPos(
  data: ReceiptPrintData,
  width: ThermalPaperWidth = 58,
): Uint8Array {
  const body = formatReceiptText(data, width)
  const qrPayload = data.qrCodePayload?.trim()
  const moduleSize = width === 58 ? 4 : 5
  const chunks: Uint8Array[] = [initPrinter(), align(0), bold(false), textBlock(body)]

  if (qrPayload) {
    chunks.push(align(1), encodeQrCommand(qrPayload, moduleSize), align(0), feedLines(1))
  }

  chunks.push(feedLines(2), partialCut())
  return concatBytes(chunks)
}

/** Build ESC/POS production label bytes (compact + QR). */
export function encodeProductionLabelEscPos(
  data: ProductionLabelData,
  width: ThermalPaperWidth = 58,
): Uint8Array {
  const body = formatProductionLabelText(data, width)
  const qrPayload = data.qrCodePayload.trim()
  const moduleSize = width === 58 ? 5 : 6
  return concatBytes([
    initPrinter(),
    align(0),
    bold(true),
    textBlock(body),
    bold(false),
    align(1),
    encodeQrCommand(qrPayload, moduleSize),
    align(0),
    feedLines(2),
    partialCut(),
  ])
}

/** True when buffer starts with ESC @ initialize and contains printable ASCII body. */
export function isValidEscPosPayload(buffer: Uint8Array): boolean {
  if (buffer.length < 4) return false
  if (buffer[0] !== ESC || buffer[1] !== 0x40) return false
  let hasText = false
  for (let i = 2; i < buffer.length; i += 1) {
    const value = buffer[i] ?? 0
    if (value >= 0x20 && value <= 0x7e) {
      hasText = true
      break
    }
  }
  return hasText
}

export function estimateLineWidth(width: ThermalPaperWidth): number {
  return charsPerLine(width)
}

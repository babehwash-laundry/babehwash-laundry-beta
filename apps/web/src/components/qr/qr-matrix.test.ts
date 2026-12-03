import { describe, expect, it } from 'vitest'
import { buildQrMatrix, getQrSize } from './qr-matrix'

describe('buildQrMatrix', () => {
  it('builds a square matrix for short order payloads', () => {
    const payload = 'BW-CIP-0001'
    const matrix = buildQrMatrix(payload)
    const size = getQrSize(payload)
    expect(matrix).toHaveLength(size)
    expect(matrix.every((row) => row.length === size)).toBe(true)
    expect(matrix.some((row) => row.some(Boolean))).toBe(true)
  })

  it('is deterministic for the same payload', () => {
    const a = buildQrMatrix('BW|ORDER|42')
    const b = buildQrMatrix('BW|ORDER|42')
    expect(a).toEqual(b)
  })
})

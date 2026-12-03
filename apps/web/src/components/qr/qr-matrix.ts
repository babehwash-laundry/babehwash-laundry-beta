/**
 * Compact QR Code matrix generator (byte mode, ECC level M).
 * Enough for short laundry order / QR payloads without a package dependency.
 */

type QrVersionCapacity = {
  version: number
  size: number
  dataCodewords: number
  ecCodewordsPerBlock: number
  blocks: number
}

/** Version capacities for ECC-M byte mode (payload bytes before headers). */
const VERSION_TABLE: QrVersionCapacity[] = [
  { version: 1, size: 21, dataCodewords: 16, ecCodewordsPerBlock: 10, blocks: 1 },
  { version: 2, size: 25, dataCodewords: 28, ecCodewordsPerBlock: 16, blocks: 1 },
  { version: 3, size: 29, dataCodewords: 44, ecCodewordsPerBlock: 26, blocks: 1 },
  { version: 4, size: 33, dataCodewords: 64, ecCodewordsPerBlock: 18, blocks: 2 },
  { version: 5, size: 37, dataCodewords: 86, ecCodewordsPerBlock: 24, blocks: 2 },
  { version: 6, size: 41, dataCodewords: 108, ecCodewordsPerBlock: 16, blocks: 4 },
  { version: 7, size: 45, dataCodewords: 124, ecCodewordsPerBlock: 18, blocks: 4 },
  { version: 8, size: 49, dataCodewords: 154, ecCodewordsPerBlock: 22, blocks: 4 },
  { version: 9, size: 53, dataCodewords: 182, ecCodewordsPerBlock: 22, blocks: 5 },
  { version: 10, size: 57, dataCodewords: 216, ecCodewordsPerBlock: 26, blocks: 5 },
]

const EXP = Array.from({ length: 512 }, () => 0)
const LOG = Array.from({ length: 256 }, () => 0)

;(() => {
  let value = 1
  for (let i = 0; i < 255; i += 1) {
    EXP[i] = value
    LOG[value] = i
    value <<= 1
    if (value & 0x100) value ^= 0x11d
  }
  for (let i = 255; i < 512; i += 1) {
    EXP[i] = EXP[i - 255] ?? 0
  }
})()

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0
  const logA = LOG[a] ?? 0
  const logB = LOG[b] ?? 0
  return EXP[logA + logB] ?? 0
}

function rsGenerator(ecCount: number): number[] {
  let poly = [1]
  for (let i = 0; i < ecCount; i += 1) {
    const next = Array.from({ length: poly.length + 1 }, () => 0)
    for (let j = 0; j < poly.length; j += 1) {
      const coefficient = poly[j] ?? 0
      next[j] = (next[j] ?? 0) ^ coefficient
      next[j + 1] = (next[j + 1] ?? 0) ^ gfMul(coefficient, EXP[i] ?? 0)
    }
    poly = next
  }
  return poly
}

function rsEncode(data: number[], ecCount: number): number[] {
  const gen = rsGenerator(ecCount)
  const result = Array.from({ length: data.length + ecCount }, () => 0)
  for (let i = 0; i < data.length; i += 1) result[i] = data[i] ?? 0
  for (let i = 0; i < data.length; i += 1) {
    const factor = result[i] ?? 0
    if (factor === 0) continue
    for (let j = 0; j < gen.length; j += 1) {
      result[i + j] = (result[i + j] ?? 0) ^ gfMul(gen[j] ?? 0, factor)
    }
  }
  return result.slice(data.length)
}

function chooseVersion(byteLength: number): QrVersionCapacity {
  // Mode indicator (4) + length (8 for v1-9, 16 for v10+) + data + terminator ≈ overhead 4 bytes
  const needed = byteLength + 3
  for (const row of VERSION_TABLE) {
    if (needed <= row.dataCodewords) return row
  }
  throw new Error('QR payload terlalu panjang untuk generator ringan ini.')
}

function toBytes(text: string): number[] {
  const encoder = new TextEncoder()
  return [...encoder.encode(text)]
}

function buildDataCodewords(payload: number[], capacity: QrVersionCapacity): number[] {
  const bits: number[] = []
  const pushBits = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i -= 1) bits.push((value >>> i) & 1)
  }

  pushBits(0b0100, 4) // byte mode
  const lengthBits = capacity.version >= 10 ? 16 : 8
  pushBits(payload.length, lengthBits)
  for (const byte of payload) pushBits(byte, 8)

  // Terminator
  const capacityBits = capacity.dataCodewords * 8
  const terminator = Math.min(4, capacityBits - bits.length)
  for (let i = 0; i < terminator; i += 1) bits.push(0)
  while (bits.length % 8 !== 0) bits.push(0)

  const codewords: number[] = []
  for (let i = 0; i < bits.length; i += 8) {
    let value = 0
    for (let j = 0; j < 8; j += 1) value = (value << 1) | (bits[i + j] ?? 0)
    codewords.push(value)
  }

  const padBytes = [0xec, 0x11]
  let padIndex = 0
  while (codewords.length < capacity.dataCodewords) {
    codewords.push(padBytes[padIndex % 2]!)
    padIndex += 1
  }
  return codewords
}

function interleave(data: number[], capacity: QrVersionCapacity): number[] {
  const blockCount = capacity.blocks
  const ecPerBlock = capacity.ecCodewordsPerBlock
  const totalData = capacity.dataCodewords
  const shortBlockData = Math.floor(totalData / blockCount)
  const longBlockCount = totalData % blockCount

  const dataBlocks: number[][] = []
  const ecBlocks: number[][] = []
  let offset = 0
  for (let i = 0; i < blockCount; i += 1) {
    const size = shortBlockData + (i >= blockCount - longBlockCount ? 1 : 0)
    const block = data.slice(offset, offset + size)
    offset += size
    dataBlocks.push(block)
    ecBlocks.push(rsEncode(block, ecPerBlock))
  }

  const result: number[] = []
  const maxData = Math.max(...dataBlocks.map((block) => block.length))
  for (let i = 0; i < maxData; i += 1) {
    for (const block of dataBlocks) {
      if (i < block.length) result.push(block[i]!)
    }
  }
  for (let i = 0; i < ecPerBlock; i += 1) {
    for (const block of ecBlocks) result.push(block[i]!)
  }
  return result
}

function lockModule(locked: boolean[][], row: number, col: number) {
  if (row < 0 || col < 0 || row >= locked.length || col >= locked.length) return
  locked[row]![col] = true
}

function placeFinder(matrix: number[][], locked: boolean[][], row: number, col: number) {
  for (let r = -1; r <= 7; r += 1) {
    for (let c = -1; c <= 7; c += 1) {
      const rr = row + r
      const cc = col + c
      if (rr < 0 || cc < 0 || rr >= matrix.length || cc >= matrix.length) continue
      const inPattern = r >= 0 && r <= 6 && c >= 0 && c <= 6
      const dark =
        inPattern &&
        (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4))
      matrix[rr]![cc] = dark ? 1 : 0
      locked[rr]![cc] = true
    }
  }
}

function placeTiming(matrix: number[][], locked: boolean[][]) {
  for (let i = 8; i < matrix.length - 8; i += 1) {
    const dark = i % 2 === 0
    if (!locked[6]![i]) {
      matrix[6]![i] = dark ? 1 : 0
      locked[6]![i] = true
    }
    if (!locked[i]![6]) {
      matrix[i]![6] = dark ? 1 : 0
      locked[i]![6] = true
    }
  }
}

function placeDarkModule(matrix: number[][], locked: boolean[][], version: number) {
  const row = 4 * version + 9
  const col = 8
  matrix[row]![col] = 1
  locked[row]![col] = true
}

function placeAlignment(matrix: number[][], locked: boolean[][], version: number) {
  if (version === 1) return
  const positionsByVersion: Record<number, number[]> = {
    2: [6, 18],
    3: [6, 22],
    4: [6, 26],
    5: [6, 30],
    6: [6, 34],
    7: [6, 22, 38],
    8: [6, 24, 42],
    9: [6, 26, 46],
    10: [6, 28, 50],
  }
  const positions = positionsByVersion[version] ?? []
  for (const row of positions) {
    for (const col of positions) {
      if (locked[row]?.[col]) continue
      for (let r = -2; r <= 2; r += 1) {
        for (let c = -2; c <= 2; c += 1) {
          const dark = r === -2 || r === 2 || c === -2 || c === 2 || (r === 0 && c === 0)
          const rr = row + r
          const cc = col + c
          matrix[rr]![cc] = dark ? 1 : 0
          locked[rr]![cc] = true
        }
      }
    }
  }
}

function reserveFormatAreas(locked: boolean[][]) {
  const size = locked.length
  for (let i = 0; i < 9; i += 1) {
    lockModule(locked, 8, i)
    lockModule(locked, i, 8)
    lockModule(locked, 8, size - 1 - i)
    lockModule(locked, size - 1 - i, 8)
  }
}

function maskFn(mask: number, row: number, col: number): boolean {
  switch (mask) {
    case 0:
      return (row + col) % 2 === 0
    case 1:
      return row % 2 === 0
    case 2:
      return col % 3 === 0
    case 3:
      return (row + col) % 3 === 0
    case 4:
      return (Math.floor(row / 2) + Math.floor(col / 3)) % 2 === 0
    case 5:
      return ((row * col) % 2) + ((row * col) % 3) === 0
    case 6:
      return (((row * col) % 2) + ((row * col) % 3)) % 2 === 0
    default:
      return (((row + col) % 2) + ((row * col) % 3)) % 2 === 0
  }
}

function placeData(matrix: number[][], locked: boolean[][], codewords: number[], mask: number) {
  const size = matrix.length
  const bits: number[] = []
  for (const word of codewords) {
    for (let i = 7; i >= 0; i -= 1) bits.push((word >>> i) & 1)
  }
  let bitIndex = 0
  let direction = -1
  let col = size - 1
  while (col > 0) {
    if (col === 6) col -= 1
    for (let i = 0; i < size; i += 1) {
      const row = direction < 0 ? size - 1 - i : i
      for (let c = 0; c < 2; c += 1) {
        const cc = col - c
        if (locked[row]![cc]) continue
        const bit = bits[bitIndex] ?? 0
        bitIndex += 1
        const dark = bit === 1
        matrix[row]![cc] = maskFn(mask, row, cc) ? (dark ? 0 : 1) : dark ? 1 : 0
      }
    }
    direction *= -1
    col -= 2
  }
}

function formatBits(mask: number): number {
  // ECC-M = 00
  const data = (0b00 << 3) | mask
  let rem = data << 10
  const poly = 0b10100110111
  for (let i = 14; i >= 10; i -= 1) {
    if (((rem >>> i) & 1) !== 0) rem ^= poly << (i - 10)
  }
  return ((data << 10) | rem) ^ 0b101010000010010
}

function placeFormat(matrix: number[][], mask: number) {
  const bits = formatBits(mask)
  const size = matrix.length
  const positions: Array<[number, number]> = []
  for (let i = 0; i <= 5; i += 1) positions.push([8, i])
  positions.push([8, 7], [8, 8], [7, 8])
  for (let i = 5; i >= 0; i -= 1) positions.push([i, 8])

  for (let i = 0; i < 15; i += 1) {
    const dark = ((bits >>> (14 - i)) & 1) === 1
    const [r, c] = positions[i]!
    matrix[r]![c] = dark ? 1 : 0
  }

  for (let i = 0; i < 8; i += 1) {
    const dark = ((bits >>> (14 - i)) & 1) === 1
    matrix[8]![size - 1 - i] = dark ? 1 : 0
  }
  for (let i = 8; i < 15; i += 1) {
    const dark = ((bits >>> (14 - i)) & 1) === 1
    matrix[size - 15 + i]![8] = dark ? 1 : 0
  }
}

function scoreMatrix(matrix: number[][]): number {
  // Lightweight penalty: prefer fewer dark modules imbalance + finder-like runs.
  const size = matrix.length
  let dark = 0
  let score = 0
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (matrix[r]![c]) dark += 1
      if (c < size - 4) {
        const run =
          matrix[r]![c] === matrix[r]![c + 1] &&
          matrix[r]![c] === matrix[r]![c + 2] &&
          matrix[r]![c] === matrix[r]![c + 3] &&
          matrix[r]![c] === matrix[r]![c + 4]
        if (run) score += 3
      }
      if (r < size - 4) {
        const run =
          matrix[r]![c] === matrix[r + 1]![c] &&
          matrix[r]![c] === matrix[r + 2]![c] &&
          matrix[r]![c] === matrix[r + 3]![c] &&
          matrix[r]![c] === matrix[r + 4]![c]
        if (run) score += 3
      }
    }
  }
  const total = size * size
  const percent = (dark * 100) / total
  score += Math.floor(Math.abs(percent - 50) / 5) * 10
  return score
}

/** Build a boolean matrix (true = dark module) for the given payload. */
export function buildQrMatrix(payload: string): boolean[][] {
  const text = payload.trim()
  if (!text) {
    throw new Error('QR payload kosong.')
  }

  const bytes = toBytes(text)
  const capacity = chooseVersion(bytes.length)
  const dataCodewords = buildDataCodewords(bytes, capacity)
  const codewords = interleave(dataCodewords, capacity)
  const size = capacity.size

  let best: number[][] | null = null
  let bestScore = Number.POSITIVE_INFINITY

  for (let mask = 0; mask < 8; mask += 1) {
    const matrix = Array.from({ length: size }, () => Array<number>(size).fill(0))
    const locked = Array.from({ length: size }, () => Array<boolean>(size).fill(false))

    placeFinder(matrix, locked, 0, 0)
    placeFinder(matrix, locked, 0, size - 7)
    placeFinder(matrix, locked, size - 7, 0)
    placeTiming(matrix, locked)
    placeAlignment(matrix, locked, capacity.version)
    placeDarkModule(matrix, locked, capacity.version)
    reserveFormatAreas(locked)
    placeData(matrix, locked, codewords, mask)
    placeFormat(matrix, mask)

    const score = scoreMatrix(matrix)
    if (score < bestScore) {
      bestScore = score
      best = matrix
    }
  }

  return (best ?? []).map((row) => row.map((cell) => cell === 1))
}

export function getQrSize(payload: string): number {
  return chooseVersion(toBytes(payload.trim()).length).size
}

import { ATTACHMENT_MAX_BYTES } from '@babehwash-laundry-beta/shared/contracts'

const MAX_EDGE = 1600
const QUALITY_STEPS = [0.82, 0.72, 0.62, 0.5] as const

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      URL.revokeObjectURL(url)
      resolve(image)
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Gagal membaca foto.'))
    }
    image.src = url
  })
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), type, quality)
  })
}

/**
 * Compresses a proof photo for POS upload (lossy WebP/JPEG under 2 MB).
 * Falls back to the original file when compression is unavailable or larger.
 */
export async function compressPosProofImage(file: File): Promise<File> {
  if (!file.type.startsWith('image/')) {
    throw new Error('File harus berupa gambar.')
  }
  if (file.size <= 400_000) return file

  if (typeof document === 'undefined') return file

  const image = await loadImage(file)
  const scale = Math.min(1, MAX_EDGE / Math.max(image.width, image.height))
  const width = Math.max(1, Math.round(image.width * scale))
  const height = Math.max(1, Math.round(image.height * scale))

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return file

  ctx.drawImage(image, 0, 0, width, height)

  const preferWebp = typeof canvas.toBlob === 'function'
  const mimeType = preferWebp ? 'image/webp' : 'image/jpeg'
  const extension = mimeType === 'image/webp' ? 'webp' : 'jpg'
  const baseName = file.name.replace(/\.[^.]+$/, '') || 'bukti-item'

  let best: Blob | null = null
  for (const quality of QUALITY_STEPS) {
    const blob = await canvasToBlob(canvas, mimeType, quality)
    if (!blob) continue
    best = blob
    if (blob.size <= ATTACHMENT_MAX_BYTES) break
  }

  if (!best || best.size >= file.size) return file
  if (best.size > ATTACHMENT_MAX_BYTES) {
    throw new Error('Foto masih terlalu besar setelah dikompresi (maks. 2 MB).')
  }

  return new File([best], `${baseName}.${extension}`, {
    type: mimeType,
    lastModified: Date.now(),
  })
}

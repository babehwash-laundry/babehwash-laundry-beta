import { PhotonImage, SamplingFilter, resize } from '@cf-wasm/photon'
import {
  ATTACHMENT_IMAGE_MIME_TYPES,
  ATTACHMENT_MAX_BYTES,
  AttachmentMimeTypeDTOSchema,
  type AttachmentMimeTypeDTO,
} from '@babehwash-laundry-beta/shared/contracts'

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const
const JPEG_SIGNATURE = [0xff, 0xd8, 0xff] as const
const RIFF_SIGNATURE = [0x52, 0x49, 0x46, 0x46] as const
const WEBP_SIGNATURE = [0x57, 0x45, 0x42, 0x50] as const
const PDF_SIGNATURE = [0x25, 0x50, 0x44, 0x46, 0x2d] as const
const MAX_ATTACHMENT_IMAGE_DIMENSION = 1920
const WEBP_OUTPUT_QUALITY = 80

export class AttachmentValidationError extends Error {
  readonly code = 'validation_error' as const

  constructor(message: string) {
    super(message)
    this.name = 'AttachmentValidationError'
  }
}

export type PrepareAttachmentInput = {
  fileName: string
  bytes: Uint8Array | ArrayBuffer
  declaredMimeType?: string | null
  images?: ImagesBinding
}

export type PreparedAttachmentPayload = {
  fileName: string
  mimeType: AttachmentMimeTypeDTO
  sizeBytes: number
  bytes: Uint8Array
  converted: boolean
}

function matchesBytes(bytes: Uint8Array, offset: number, signature: readonly number[]): boolean {
  if (bytes.length < offset + signature.length) return false
  for (let i = 0; i < signature.length; i += 1) {
    if (bytes[offset + i] !== signature[i]) return false
  }
  return true
}

/**
 * Detects the attachment MIME type from file magic bytes (`JPEG`, `PNG`, `WEBP`, `PDF`).
 */
export function detectAttachmentMimeType(bytes: Uint8Array): AttachmentMimeTypeDTO | null {
  if (matchesBytes(bytes, 0, PNG_SIGNATURE)) return 'image/png'
  if (matchesBytes(bytes, 0, JPEG_SIGNATURE)) return 'image/jpeg'
  if (matchesBytes(bytes, 0, RIFF_SIGNATURE) && matchesBytes(bytes, 8, WEBP_SIGNATURE)) {
    return 'image/webp'
  }
  if (matchesBytes(bytes, 0, PDF_SIGNATURE)) return 'application/pdf'
  return null
}

export function isImageAttachmentMimeType(mimeType: AttachmentMimeTypeDTO): boolean {
  return (ATTACHMENT_IMAGE_MIME_TYPES as readonly string[]).includes(mimeType)
}

/**
 * Normalizes filename extensions to `.webp` for converted images while keeping PDF filenames intact.
 */
export function normalizeAttachmentFileName(
  fileName: string,
  mimeType: AttachmentMimeTypeDTO,
): string {
  const trimmed = fileName.trim()
  if (mimeType === 'application/pdf') {
    return trimmed.length > 0 ? trimmed : 'lampiran.pdf'
  }
  const base = trimmed.length > 0 ? trimmed : 'lampiran'
  const stem = base.replace(/\.(jpe?g|png|webp)$/i, '')
  return `${stem.length > 0 ? stem : 'lampiran'}.webp`
}

async function convertWithImagesBinding(
  bytes: Uint8Array,
  images: ImagesBinding,
): Promise<Uint8Array> {
  const inputStream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes)
      controller.close()
    },
  })

  try {
    const pipeline = images.input(inputStream)
    const resized =
      typeof pipeline.transform === 'function'
        ? pipeline.transform({
            width: MAX_ATTACHMENT_IMAGE_DIMENSION,
            height: MAX_ATTACHMENT_IMAGE_DIMENSION,
            fit: 'scale-down',
          })
        : pipeline
    const transformed = await resized.output({
      format: 'image/webp',
      quality: WEBP_OUTPUT_QUALITY,
    })
    const response = transformed.response()
    const converted = new Uint8Array(await response.arrayBuffer())
    if (detectAttachmentMimeType(converted) !== 'image/webp') {
      throw new Error('Cloudflare Images binding returned non-WebP output')
    }
    return converted
  } catch (error) {
    if (
      error &&
      typeof error === 'object' &&
      'code' in error &&
      (error as { code?: unknown }).code === 9412
    ) {
      throw new AttachmentValidationError('File gambar tidak valid atau rusak')
    }
    throw error
  }
}

function convertWithPhotonWasm(bytes: Uint8Array): Uint8Array {
  let image: PhotonImage | null = null
  let resized: PhotonImage | null = null
  try {
    image = PhotonImage.new_from_byteslice(bytes)
    const width = image.get_width()
    const height = image.get_height()
    if (width > MAX_ATTACHMENT_IMAGE_DIMENSION || height > MAX_ATTACHMENT_IMAGE_DIMENSION) {
      const scale = MAX_ATTACHMENT_IMAGE_DIMENSION / Math.max(width, height)
      const targetWidth = Math.max(1, Math.round(width * scale))
      const targetHeight = Math.max(1, Math.round(height * scale))
      resized = resize(image, targetWidth, targetHeight, SamplingFilter.Lanczos3)
      return new Uint8Array(resized.get_bytes_webp())
    }
    const webpBytes = image.get_bytes_webp()
    return new Uint8Array(webpBytes)
  } catch {
    throw new AttachmentValidationError('File gambar tidak valid atau rusak')
  } finally {
    resized?.free()
    image?.free()
  }
}

/**
 * Converts a validated image buffer (`JPEG`, `PNG`, `WEBP`) to WebP bytes.
 * Prefers Cloudflare `IMAGES` binding when present, falling back to `@cf-wasm/photon` WASM.
 */
export async function convertImageToWebp(
  bytes: Uint8Array,
  options?: { images?: ImagesBinding },
): Promise<Uint8Array> {
  if (options?.images) {
    return convertWithImagesBinding(bytes, options.images)
  }
  return convertWithPhotonWasm(bytes)
}

/**
 * Validates raw attachment size and magic bytes, converts images to `image/webp`,
 * and passes `application/pdf` through unchanged.
 */
export async function prepareAttachmentPayload(
  input: PrepareAttachmentInput,
): Promise<PreparedAttachmentPayload> {
  const rawBytes = input.bytes instanceof Uint8Array ? input.bytes : new Uint8Array(input.bytes)

  if (rawBytes.byteLength === 0) {
    throw new AttachmentValidationError('File lampiran kosong')
  }
  if (rawBytes.byteLength > ATTACHMENT_MAX_BYTES) {
    throw new AttachmentValidationError('Ukuran lampiran melebihi 2 MB')
  }

  const declared = input.declaredMimeType?.trim().toLowerCase() ?? ''
  if (declared.length > 0 && !AttachmentMimeTypeDTOSchema.safeParse(declared).success) {
    throw new AttachmentValidationError('Format lampiran harus PDF, JPEG, PNG, atau WebP')
  }

  const detectedMimeType = detectAttachmentMimeType(rawBytes)
  if (!detectedMimeType) {
    throw new AttachmentValidationError('Format lampiran harus PDF, JPEG, PNG, atau WebP')
  }

  if (declared.length > 0 && declared !== detectedMimeType) {
    throw new AttachmentValidationError('Tipe MIME file tidak sesuai dengan isi file')
  }

  if (detectedMimeType === 'application/pdf') {
    return {
      fileName: normalizeAttachmentFileName(input.fileName, 'application/pdf'),
      mimeType: 'application/pdf',
      sizeBytes: rawBytes.byteLength,
      bytes: rawBytes,
      converted: false,
    }
  }

  const convertedBytes = await convertImageToWebp(rawBytes, { images: input.images })
  if (detectAttachmentMimeType(convertedBytes) !== 'image/webp') {
    throw new AttachmentValidationError('File gambar tidak valid atau rusak')
  }

  // Photon WASM only encodes lossless WebP, which can inflate photographic JPEGs/PNGs past
  // the 2 MB upload limit (and occasionally inflate WebP inputs). Keep the validated original
  // bytes when conversion would exceed 2 MB, or when re-encoding WebP does not reduce size.
  const keepOriginalBytes =
    convertedBytes.byteLength > ATTACHMENT_MAX_BYTES ||
    (detectedMimeType === 'image/webp' && rawBytes.byteLength <= convertedBytes.byteLength)

  if (keepOriginalBytes) {
    return {
      fileName:
        input.fileName.trim().length > 0
          ? input.fileName.trim()
          : normalizeAttachmentFileName(input.fileName, detectedMimeType),
      mimeType: detectedMimeType,
      sizeBytes: rawBytes.byteLength,
      bytes: rawBytes,
      converted: detectedMimeType === 'image/webp',
    }
  }

  return {
    fileName: normalizeAttachmentFileName(input.fileName, 'image/webp'),
    mimeType: 'image/webp',
    sizeBytes: convertedBytes.byteLength,
    bytes: convertedBytes,
    converted: true,
  }
}

import { PhotonImage } from '@cf-wasm/photon'
import { ATTACHMENT_MAX_BYTES } from '@babehwash-laundry-beta/shared/contracts'
import { describe, expect, it, vi } from 'vitest'
import {
  createAttachmentObjectKey,
  createMemoryAttachmentStorage,
  createR2AttachmentStorage,
  resolveAttachmentStorage,
} from './r2'
import {
  AttachmentValidationError,
  detectAttachmentMimeType,
  normalizeAttachmentFileName,
  prepareAttachmentPayload,
} from './webp'

function makeSampleImages() {
  // 4x4 RGBA grid with distinct colors
  const rgba = new Uint8Array(4 * 4 * 4)
  for (let i = 0; i < 16; i += 1) {
    rgba[i * 4] = (i * 17) % 256
    rgba[i * 4 + 1] = (i * 43) % 256
    rgba[i * 4 + 2] = (i * 97) % 256
    rgba[i * 4 + 3] = 255
  }
  const image = new PhotonImage(rgba, 4, 4)
  try {
    return {
      png: new Uint8Array(image.get_bytes()),
      jpeg: new Uint8Array(image.get_bytes_jpeg(85)),
      webp: new Uint8Array(image.get_bytes_webp()),
    }
  } finally {
    image.free()
  }
}

function makeSamplePdf(): Uint8Array {
  return new TextEncoder().encode('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n')
}

function assertWebpMagicHeader(bytes: Uint8Array) {
  expect(bytes.byteLength).toBeGreaterThanOrEqual(12)
  expect(String.fromCharCode(...bytes.slice(0, 4))).toBe('RIFF')
  expect(String.fromCharCode(...bytes.slice(8, 12))).toBe('WEBP')
}

describe('storage/webp', () => {
  it('rejects empty files and files exceeding ATTACHMENT_MAX_BYTES (2 MB)', async () => {
    await expect(
      prepareAttachmentPayload({
        fileName: 'empty.png',
        bytes: new Uint8Array(0),
        declaredMimeType: 'image/png',
      }),
    ).rejects.toThrow(AttachmentValidationError)

    const oversized = new Uint8Array(ATTACHMENT_MAX_BYTES + 1)
    oversized.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

    await expect(
      prepareAttachmentPayload({
        fileName: 'too-big.png',
        bytes: oversized,
        declaredMimeType: 'image/png',
      }),
    ).rejects.toThrow(/2 MB/)
  })

  it('rejects unsupported MIME types, invalid magic bytes, and MIME mismatches', async () => {
    const { png } = makeSampleImages()
    const pdf = makeSamplePdf()

    await expect(
      prepareAttachmentPayload({
        fileName: 'notes.txt',
        bytes: new TextEncoder().encode('hello world'),
        declaredMimeType: 'text/plain',
      }),
    ).rejects.toThrow(AttachmentValidationError)

    await expect(
      prepareAttachmentPayload({
        fileName: 'fake.png',
        bytes: new TextEncoder().encode('not actually a png'),
        declaredMimeType: 'image/png',
      }),
    ).rejects.toThrow(AttachmentValidationError)

    await expect(
      prepareAttachmentPayload({
        fileName: 'spoofed.jpg',
        bytes: png,
        declaredMimeType: 'image/jpeg',
      }),
    ).rejects.toThrow(AttachmentValidationError)

    await expect(
      prepareAttachmentPayload({
        fileName: 'pdf-as-png.png',
        bytes: pdf,
        declaredMimeType: 'image/png',
      }),
    ).rejects.toThrow(AttachmentValidationError)
  })

  it('rejects corrupt image bytes even when the magic header matches', async () => {
    const corruptPng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0xff])

    await expect(
      prepareAttachmentPayload({
        fileName: 'corrupt.png',
        bytes: corruptPng,
        declaredMimeType: 'image/png',
      }),
    ).rejects.toThrow(AttachmentValidationError)
  })

  it('converts PNG, JPEG, and WEBP inputs to valid WebP via WASM fallback and normalizes filenames', async () => {
    const { png, jpeg, webp } = makeSampleImages()

    const fromPng = await prepareAttachmentPayload({
      fileName: 'struk.belanjaku.PNG',
      bytes: png,
      declaredMimeType: 'image/png',
    })
    expect(fromPng.mimeType).toBe('image/webp')
    expect(fromPng.fileName).toBe('struk.belanjaku.webp')
    expect(fromPng.converted).toBe(true)
    expect(fromPng.sizeBytes).toBe(fromPng.bytes.byteLength)
    assertWebpMagicHeader(fromPng.bytes)
    expect(detectAttachmentMimeType(fromPng.bytes)).toBe('image/webp')

    const fromJpeg = await prepareAttachmentPayload({
      fileName: 'kwitansi.jpeg',
      bytes: jpeg,
      declaredMimeType: 'image/jpeg',
    })
    expect(fromJpeg.mimeType).toBe('image/webp')
    expect(fromJpeg.fileName).toBe('kwitansi.webp')
    expect(fromJpeg.converted).toBe(true)
    assertWebpMagicHeader(fromJpeg.bytes)

    const fromWebp = await prepareAttachmentPayload({
      fileName: 'foto.webp',
      bytes: webp,
    })
    expect(fromWebp.mimeType).toBe('image/webp')
    expect(fromWebp.fileName).toBe('foto.webp')
    expect(fromWebp.converted).toBe(true)
    assertWebpMagicHeader(fromWebp.bytes)

    expect(normalizeAttachmentFileName('receipt', 'image/webp')).toBe('receipt.webp')
    expect(normalizeAttachmentFileName('invoice.pdf', 'application/pdf')).toBe('invoice.pdf')
  })

  it('prefers Cloudflare IMAGES binding when available at runtime', async () => {
    const { png, webp } = makeSampleImages()
    const output = vi.fn().mockResolvedValue({
      response: () => new Response(webp, { headers: { 'Content-Type': 'image/webp' } }),
      contentType: () => 'image/webp',
      image: () => new ReadableStream(),
    })
    const transform = vi.fn().mockReturnValue({ output })
    const input = vi.fn().mockReturnValue({ transform, output })
    const images = { input } as unknown as ImagesBinding

    const result = await prepareAttachmentPayload({
      fileName: 'nota.png',
      bytes: png,
      declaredMimeType: 'image/png',
      images,
    })

    expect(input).toHaveBeenCalledTimes(1)
    expect(transform).toHaveBeenCalledWith({
      width: 1920,
      height: 1920,
      fit: 'scale-down',
    })
    expect(output).toHaveBeenCalledWith({ format: 'image/webp', quality: 80 })
    expect(result.mimeType).toBe('image/webp')
    expect(result.fileName).toBe('nota.webp')
    expect(result.bytes).toEqual(webp)
  })

  it('keeps original JPEG bytes when WebP output exceeds the 2 MB limit', async () => {
    const { jpeg, webp } = makeSampleImages()
    const oversizedWebp = new Uint8Array(2 * 1024 * 1024 + 1024)
    oversizedWebp.set(webp.subarray(0, 16), 0)

    const images = {
      input: () => ({
        output: async () => ({
          response: () =>
            new Response(oversizedWebp, { headers: { 'Content-Type': 'image/webp' } }),
        }),
      }),
    } as unknown as ImagesBinding

    const result = await prepareAttachmentPayload({
      fileName: 'hero-photo.jpg',
      bytes: jpeg,
      declaredMimeType: 'image/jpeg',
      images,
    })
    expect(result.mimeType).toBe('image/jpeg')
    expect(result.fileName).toBe('hero-photo.jpg')
    expect(result.sizeBytes).toBe(jpeg.byteLength)
    expect(result.converted).toBe(false)
    expect(result.bytes).toEqual(jpeg)
  })

  it('passes application/pdf through unchanged', async () => {
    const pdf = makeSamplePdf()

    const result = await prepareAttachmentPayload({
      fileName: 'faktur-pajak.pdf',
      bytes: pdf,
      declaredMimeType: 'application/pdf',
    })

    expect(result.mimeType).toBe('application/pdf')
    expect(result.fileName).toBe('faktur-pajak.pdf')
    expect(result.converted).toBe(false)
    expect(result.sizeBytes).toBe(pdf.byteLength)
    expect(result.bytes).toEqual(pdf)
  })
})

describe('storage/r2', () => {
  it('generates organization-isolated object keys with .webp or .pdf extension', () => {
    const orgId = '11111111-1111-4111-8111-111111111111'
    const txnId = '22222222-2222-4222-8222-222222222222'
    const attId = '33333333-3333-4333-8333-333333333333'

    expect(
      createAttachmentObjectKey({
        organizationId: orgId,
        transactionId: txnId,
        attachmentId: attId,
        mimeType: 'image/webp',
      }),
    ).toBe(`${orgId}/${txnId}/${attId}.webp`)

    expect(
      createAttachmentObjectKey({
        organizationId: orgId,
        transactionId: txnId,
        mimeType: 'application/pdf',
      }),
    ).toMatch(new RegExp(`^${orgId}/${txnId}/[0-9a-f-]+\\.pdf$`))

    expect(() =>
      createAttachmentObjectKey({
        organizationId: '../other-org',
        transactionId: txnId,
        mimeType: 'image/webp',
      }),
    ).toThrow()
  })

  it('supports put, get, and delete lifecycle on memory storage', async () => {
    const storage = createMemoryAttachmentStorage()
    const key = 'org-1/txn-1/att-1.webp'
    const payload = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
    ])

    expect(await storage.get(key)).toBeNull()

    await storage.put(key, payload, { contentType: 'image/webp' })
    expect(storage.has(key)).toBe(true)
    expect(storage.size()).toBe(1)

    const fetched = await storage.get(key)
    expect(fetched).not.toBeNull()
    expect(fetched?.contentType).toBe('image/webp')
    expect(fetched?.size).toBe(payload.byteLength)
    expect(await fetched?.bytes()).toEqual(payload)

    const secondFetch = await storage.get(key)
    const streamBytes = new Uint8Array(await new Response(secondFetch?.body).arrayBuffer())
    expect(streamBytes).toEqual(payload)

    await storage.delete(key)
    expect(storage.has(key)).toBe(false)
    expect(await storage.get(key)).toBeNull()
  })

  it('wraps R2Bucket and resolves injected storage before UPLOADS_BUCKET and RECEIPTS_BUCKET', async () => {
    const sample = new Uint8Array([1, 2, 3, 4])
    const put = vi.fn().mockResolvedValue({})
    const get = vi.fn().mockResolvedValue({
      body: new ReadableStream({
        start(c) {
          c.enqueue(sample)
          c.close()
        },
      }),
      arrayBuffer: async () => sample.buffer,
      httpMetadata: { contentType: 'application/pdf' },
      size: 4,
      etag: 'etag-1',
    })
    const del = vi.fn().mockResolvedValue(undefined)
    const bucket = { put, get, delete: del } as unknown as R2Bucket

    const r2Storage = createR2AttachmentStorage(bucket)
    await r2Storage.put('org/txn/a.pdf', sample, { contentType: 'application/pdf' })
    expect(put).toHaveBeenCalledWith('org/txn/a.pdf', sample, {
      httpMetadata: { contentType: 'application/pdf' },
      customMetadata: undefined,
    })

    const storedObject = await r2Storage.get('org/txn/a.pdf')
    expect(storedObject?.contentType).toBe('application/pdf')
    expect(await storedObject?.bytes()).toEqual(sample)

    await r2Storage.delete([])
    expect(del).not.toHaveBeenCalled()
    await r2Storage.delete(['org/txn/a.pdf'])
    expect(del).toHaveBeenCalledWith(['org/txn/a.pdf'])

    const memory = createMemoryAttachmentStorage()
    const uploadsPut = vi.fn().mockResolvedValue({})
    const uploadsBucket = { put: uploadsPut, get, delete: del } as unknown as R2Bucket

    expect(
      resolveAttachmentStorage({ UPLOADS_BUCKET: uploadsBucket, RECEIPTS_BUCKET: bucket }, memory),
    ).toBe(memory)

    const resolvedPreferred = resolveAttachmentStorage({
      UPLOADS_BUCKET: uploadsBucket,
      RECEIPTS_BUCKET: bucket,
    })
    expect(resolvedPreferred).not.toBeNull()
    await resolvedPreferred?.put('org/txn/b.pdf', sample, { contentType: 'application/pdf' })
    expect(uploadsPut).toHaveBeenCalledTimes(1)
    expect(put).toHaveBeenCalledTimes(1)

    expect(resolveAttachmentStorage({ UPLOADS_BUCKET: uploadsBucket })).not.toBeNull()
    expect(resolveAttachmentStorage({ RECEIPTS_BUCKET: bucket })).not.toBeNull()
    expect(resolveAttachmentStorage({})).toBeNull()
  })
})

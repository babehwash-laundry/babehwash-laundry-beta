import type { AttachmentMimeTypeDTO } from '@babehwash-laundry-beta/shared/contracts'

export type StoredAttachmentObject = {
  body: ReadableStream<Uint8Array>
  arrayBuffer: () => Promise<ArrayBuffer>
  bytes: () => Promise<Uint8Array>
  contentType?: string
  size: number
  etag?: string
}

export type PutAttachmentObjectOptions = {
  contentType?: string
  customMetadata?: Record<string, string>
}

export type AttachmentStorage = {
  put: (
    key: string,
    body: Uint8Array | ArrayBuffer,
    options?: PutAttachmentObjectOptions,
  ) => Promise<void>
  get: (key: string) => Promise<StoredAttachmentObject | null>
  delete: (keys: string | string[]) => Promise<void>
}

export type MemoryAttachmentStorage = AttachmentStorage & {
  has: (key: string) => boolean
  keys: () => string[]
  size: () => number
  clear: () => void
}

function assertSafeKeySegment({ value, label }: { value: string; label: string }): string {
  const trimmed = value.trim()
  if (
    trimmed.length === 0 ||
    trimmed.includes('/') ||
    trimmed.includes('\\') ||
    trimmed.includes('..')
  ) {
    throw new Error(`Invalid attachment storage ${label}`)
  }
  return trimmed
}

export function attachmentExtensionForMimeType(mimeType: AttachmentMimeTypeDTO): 'webp' | 'pdf' {
  return mimeType === 'application/pdf' ? 'pdf' : 'webp'
}

/**
 * Builds an organization-isolated R2 object key: `{organizationId}/{transactionId}/{uuid}.{webp|pdf}`.
 */
export function createAttachmentObjectKey(input: {
  organizationId: string
  transactionId: string
  mimeType: AttachmentMimeTypeDTO
  attachmentId?: string
}): string {
  const organizationId = assertSafeKeySegment({
    value: input.organizationId,
    label: 'organizationId',
  })
  const transactionId = assertSafeKeySegment({
    value: input.transactionId,
    label: 'transactionId',
  })
  const attachmentId = assertSafeKeySegment({
    value: input.attachmentId ?? crypto.randomUUID(),
    label: 'attachmentId',
  })
  const extension = attachmentExtensionForMimeType(input.mimeType)
  return `${organizationId}/${transactionId}/${attachmentId}.${extension}`
}

/**
 * Builds a user-scoped R2 object key for custom avatars: `avatars/{userId}/{avatarId}.webp`.
 */
export function createAvatarObjectKey(input: { userId: string; avatarId?: string }): string {
  const userId = assertSafeKeySegment({ value: input.userId, label: 'userId' })
  const avatarId = assertSafeKeySegment({
    value: input.avatarId ?? crypto.randomUUID(),
    label: 'avatarId',
  })
  return `avatars/${userId}/${avatarId}.webp`
}

/**
 * Creates a Cloudflare R2-backed attachment storage adapter.
 */
export function createR2AttachmentStorage(bucket: R2Bucket): AttachmentStorage {
  return {
    async put(key, body, options) {
      await bucket.put(key, body, {
        httpMetadata: options?.contentType ? { contentType: options.contentType } : undefined,
        customMetadata: options?.customMetadata,
      })
    },
    async get(key) {
      const object = await bucket.get(key)
      if (!object) return null
      return {
        body: object.body as ReadableStream<Uint8Array>,
        arrayBuffer: () => object.arrayBuffer(),
        bytes: async () => new Uint8Array(await object.arrayBuffer()),
        contentType: object.httpMetadata?.contentType,
        size: object.size,
        etag: object.etag,
      }
    },
    async delete(keys) {
      if (Array.isArray(keys)) {
        if (keys.length === 0) return
        await bucket.delete(keys)
        return
      }
      await bucket.delete(keys)
    },
  }
}

/**
 * Resolves the attachment storage backend, preferring an injected test store,
 * then `UPLOADS_BUCKET`, with `RECEIPTS_BUCKET` kept as a legacy fallback.
 */
export function resolveAttachmentStorage(
  bindings: { UPLOADS_BUCKET?: R2Bucket; RECEIPTS_BUCKET?: R2Bucket } | undefined,
  injected?: AttachmentStorage,
): AttachmentStorage | null {
  if (injected) return injected
  const bucket = bindings?.UPLOADS_BUCKET ?? bindings?.RECEIPTS_BUCKET
  if (bucket) {
    return createR2AttachmentStorage(bucket)
  }
  return null
}

type MemoryStoredEntry = {
  bytes: Uint8Array
  contentType?: string
  customMetadata?: Record<string, string>
  etag: string
}

/**
 * Creates an in-memory attachment storage adapter for Vitest unit and route tests.
 */
export function createMemoryAttachmentStorage(): MemoryAttachmentStorage {
  const entryMap = new Map<string, MemoryStoredEntry>()

  return {
    async put(key, body, options) {
      const copied = new Uint8Array(body).slice()
      entryMap.set(key, {
        bytes: copied,
        contentType: options?.contentType,
        customMetadata: options?.customMetadata ? { ...options.customMetadata } : undefined,
        etag: crypto.randomUUID(),
      })
    },
    async get(key) {
      const entry = entryMap.get(key)
      if (!entry) return null
      const snapshot = entry.bytes.slice()
      return {
        body: new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(snapshot.slice())
            controller.close()
          },
        }),
        arrayBuffer: async () => snapshot.slice().buffer,
        bytes: async () => snapshot.slice(),
        contentType: entry.contentType,
        size: snapshot.byteLength,
        etag: entry.etag,
      }
    },
    async delete(keys) {
      const targetKeyList = Array.isArray(keys) ? keys : [keys]
      for (const key of targetKeyList) {
        entryMap.delete(key)
      }
    },
    has(key) {
      return entryMap.has(key)
    },
    keys() {
      return [...entryMap.keys()]
    },
    size() {
      return entryMap.size
    },
    clear() {
      entryMap.clear()
    },
  }
}

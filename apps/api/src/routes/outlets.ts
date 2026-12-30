import {
  ATTACHMENT_IMAGE_MIME_TYPES,
  ATTACHMENT_MAX_BYTES,
  CreateOutletInputDTOSchema,
  PaginationParamsDTOSchema,
} from '@babehwash-laundry-beta/shared/contracts'
import { Hono, type Context } from 'hono'
import { z } from 'zod/v4-mini'
import { invalidatePrincipalCache } from '../auth/jwt'
import type { Database } from '../db/client'
import type { ApiEnv } from '../env'
import { RepositoryError, errorBody, formatZodError } from '../http/errors'
import { requireOrganizationRole } from '../middleware/auth'
import { createOutlet } from '../repositories/outlets/createOutlet'
import { findOutletById } from '../repositories/outlets/findOutletById'
import { findOutletList } from '../repositories/outlets/findOutletList'
import { setOutletLogoObjectKey } from '../repositories/outlets/setOutletLogoObjectKey'
import { softDeleteOutlet } from '../repositories/outlets/softDeleteOutlet'
import { updateOutlet } from '../repositories/outlets/updateOutlet'
import { resolveAttachmentStorage, type AttachmentStorage } from '../storage/r2'
import {
  AttachmentValidationError,
  detectAttachmentMimeType,
  prepareAttachmentPayload,
} from '../storage/webp'
import { actorFromContext } from './core'

const requireCoreDataWrite = requireOrganizationRole(['owner', 'admin'], {
  readOnlyAllowed: true,
  forbiddenMessage: 'Hanya owner/admin yang dapat mengubah data outlet',
})

const UpdateOutletInputDTOSchema = z
  .object({
    name: z.optional(z.string().check(z.trim(), z.minLength(1), z.maxLength(120))),
    code: z.optional(z.string().check(z.trim(), z.minLength(1), z.maxLength(32))),
    address: z.optional(z.nullable(z.string().check(z.trim(), z.maxLength(500)))),
    phone: z.optional(z.nullable(z.string().check(z.trim(), z.maxLength(32)))),
    whatsappNumber: z.optional(z.nullable(z.string().check(z.trim(), z.maxLength(32)))),
    socialLinks: z.optional(z.nullable(z.record(z.string(), z.string()))),
    termsAndConditions: z.optional(z.nullable(z.string().check(z.maxLength(4000)))),
    taxRateBps: z.optional(z.number().check(z.int(), z.minimum(0), z.maximum(100_00))),
    serviceFee: z.optional(z.number().check(z.int(), z.minimum(0))),
    isActive: z.optional(z.boolean()),
  })
  .check(
    z.refine((value) => Object.values(value).some((fieldValue) => fieldValue !== undefined), {
      error: 'minimal satu field',
    }),
  )

function requireDb(c: Context<ApiEnv>): Database | Response {
  const database = c.get('getDatabase')?.()
  if (!database) {
    return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
  }
  return database.db
}

function createOutletLogoObjectKey(input: {
  organizationId: string
  outletId: string
  logoId?: string
}): string {
  const organizationId = input.organizationId.trim()
  const outletId = input.outletId.trim()
  const logoId = (input.logoId ?? crypto.randomUUID()).trim()
  return `logos/${organizationId}/${outletId}/${logoId}.webp`
}

async function deleteLogoSafely({
  storage,
  key,
}: {
  storage: AttachmentStorage | null
  key: string | null
}) {
  if (!key || !storage) return
  try {
    await storage.delete(key)
  } catch (error) {
    console.error('[api] Failed to clean up outlet logo object', error)
  }
}

async function parseAndPrepareLogoUpload(c: Context<ApiEnv>): Promise<
  | {
      ok: true
      prepared: Awaited<ReturnType<typeof prepareAttachmentPayload>>
    }
  | { ok: false; response: Response }
> {
  let formBody: Record<string, unknown>
  try {
    formBody = await c.req.parseBody()
  } catch {
    return {
      ok: false,
      response: c.json(
        errorBody('validation_error', 'Payload multipart/form-data tidak valid'),
        400,
      ),
    }
  }

  const uploaded = formBody.file
  if (!(uploaded instanceof File)) {
    return {
      ok: false,
      response: c.json(errorBody('validation_error', 'File logo wajib diisi'), 400),
    }
  }
  if (uploaded.size === 0) {
    return {
      ok: false,
      response: c.json(errorBody('validation_error', 'File logo kosong'), 400),
    }
  }
  if (uploaded.size > ATTACHMENT_MAX_BYTES) {
    return {
      ok: false,
      response: c.json(errorBody('validation_error', 'Ukuran logo melebihi 2 MB'), 400),
    }
  }

  const declaredMime = uploaded.type.trim().toLowerCase()
  if (
    declaredMime.length > 0 &&
    !(ATTACHMENT_IMAGE_MIME_TYPES as readonly string[]).includes(declaredMime)
  ) {
    return {
      ok: false,
      response: c.json(
        errorBody('validation_error', 'Format logo harus JPEG, PNG, atau WebP'),
        400,
      ),
    }
  }

  const rawBytes = new Uint8Array(await uploaded.arrayBuffer())
  const detectedMime = detectAttachmentMimeType(rawBytes)
  if (!detectedMime || !(ATTACHMENT_IMAGE_MIME_TYPES as readonly string[]).includes(detectedMime)) {
    return {
      ok: false,
      response: c.json(
        errorBody('validation_error', 'Format logo harus JPEG, PNG, atau WebP'),
        400,
      ),
    }
  }

  const rawFileName = uploaded.name.trim().split(/[/\\]/).pop()?.slice(0, 180) ?? 'logo'
  let prepared
  try {
    prepared = await prepareAttachmentPayload({
      fileName: rawFileName,
      bytes: rawBytes,
      declaredMimeType: uploaded.type,
      images: c.env?.IMAGES,
    })
  } catch (error) {
    if (error instanceof AttachmentValidationError) {
      return { ok: false, response: c.json(errorBody('validation_error', error.message), 400) }
    }
    throw error
  }

  if (
    !(ATTACHMENT_IMAGE_MIME_TYPES as readonly string[]).includes(prepared.mimeType) ||
    prepared.sizeBytes > ATTACHMENT_MAX_BYTES
  ) {
    return {
      ok: false,
      response: c.json(
        errorBody('validation_error', 'Format logo harus JPEG, PNG, atau WebP'),
        400,
      ),
    }
  }

  return { ok: true, prepared }
}

export const outletRoutes = new Hono<ApiEnv>()

outletRoutes.use('*', requireCoreDataWrite)

outletRoutes.get('/', async (c) => {
  const dbOrError = requireDb(c)
  if (dbOrError instanceof Response) return dbOrError
  const organizationId = c.req.param('organizationId')!
  const parsed = PaginationParamsDTOSchema.safeParse(c.req.query())
  if (!parsed.success) {
    return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
  }
  const page = await findOutletList({
    db: dbOrError,
    organizationId,
    query: parsed.data,
  })
  return c.json(page)
})

outletRoutes.get('/:outletId', async (c) => {
  const dbOrError = requireDb(c)
  if (dbOrError instanceof Response) return dbOrError
  const organizationId = c.req.param('organizationId')!
  const outletId = c.req.param('outletId')
  if (!z.uuid().safeParse(outletId).success) {
    return c.json(errorBody('validation_error', 'outletId: uuid tidak valid'), 400)
  }
  const outlet = await findOutletById({ db: dbOrError, organizationId, outletId })
  if (!outlet) return c.json(errorBody('not_found', 'Outlet tidak ditemukan'), 404)
  return c.json(outlet)
})

outletRoutes.post('/', async (c) => {
  const dbOrError = requireDb(c)
  if (dbOrError instanceof Response) return dbOrError
  const organizationId = c.req.param('organizationId')!
  const rawBody = await c.req.json().catch(() => null)
  const parsed = CreateOutletInputDTOSchema.safeParse(rawBody)
  if (!parsed.success) {
    return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
  }
  try {
    const outlet = await createOutlet({
      db: dbOrError,
      organizationId,
      input: parsed.data,
      actor: actorFromContext(c),
    })
    return c.json(outlet, 201)
  } catch (error) {
    if (error instanceof RepositoryError) {
      const status = error.code === 'conflict' ? 409 : error.code === 'not_found' ? 404 : 400
      return c.json(errorBody(error.code, error.message), status)
    }
    throw error
  }
})

outletRoutes.patch('/:outletId', async (c) => {
  const dbOrError = requireDb(c)
  if (dbOrError instanceof Response) return dbOrError
  const organizationId = c.req.param('organizationId')!
  const outletId = c.req.param('outletId')
  if (!z.uuid().safeParse(outletId).success) {
    return c.json(errorBody('validation_error', 'outletId: uuid tidak valid'), 400)
  }
  const rawBody = await c.req.json().catch(() => null)
  const parsed = UpdateOutletInputDTOSchema.safeParse(rawBody)
  if (!parsed.success) {
    return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
  }
  try {
    const updated = await updateOutlet({
      db: dbOrError,
      organizationId,
      outletId,
      input: parsed.data,
      actor: actorFromContext(c),
    })
    if (!updated) return c.json(errorBody('not_found', 'Outlet tidak ditemukan'), 404)
    const principal = c.get('principal')
    if (principal) {
      invalidatePrincipalCache(principal.user.id)
    }
    return c.json(updated)
  } catch (error) {
    if (error instanceof RepositoryError) {
      const status = error.code === 'conflict' ? 409 : error.code === 'not_found' ? 404 : 400
      return c.json(errorBody(error.code, error.message), status)
    }
    throw error
  }
})

outletRoutes.delete('/:outletId', async (c) => {
  const dbOrError = requireDb(c)
  if (dbOrError instanceof Response) return dbOrError
  const organizationId = c.req.param('organizationId')!
  const outletId = c.req.param('outletId')
  if (!z.uuid().safeParse(outletId).success) {
    return c.json(errorBody('validation_error', 'outletId: uuid tidak valid'), 400)
  }
  const result = await softDeleteOutlet({
    db: dbOrError,
    organizationId,
    outletId,
    actor: actorFromContext(c),
  })
  if (result === 'missing') {
    return c.json(errorBody('not_found', 'Outlet tidak ditemukan'), 404)
  }
  const principal = c.get('principal')
  if (principal) {
    invalidatePrincipalCache(principal.user.id)
  }
  return c.json({ ok: true })
})

outletRoutes.post('/:outletId/logo', async (c) => {
  const dbOrError = requireDb(c)
  if (dbOrError instanceof Response) return dbOrError
  const organizationId = c.req.param('organizationId')!
  const outletId = c.req.param('outletId')
  if (!z.uuid().safeParse(outletId).success) {
    return c.json(errorBody('validation_error', 'outletId: uuid tidak valid'), 400)
  }

  const storage = resolveAttachmentStorage(c.env, c.var.storage)
  if (!storage) {
    return c.json(errorBody('internal_error', 'Storage belum dikonfigurasi'), 503)
  }

  const existing = await findOutletById({ db: dbOrError, organizationId, outletId })
  if (!existing) return c.json(errorBody('not_found', 'Outlet tidak ditemukan'), 404)

  const upload = await parseAndPrepareLogoUpload(c)
  if (!upload.ok) return upload.response
  const { prepared } = upload

  const objectKey = createOutletLogoObjectKey({ organizationId, outletId })
  await storage.put(objectKey, prepared.bytes, {
    contentType: prepared.mimeType,
    customMetadata: { organizationId, outletId },
  })

  try {
    const updated = await setOutletLogoObjectKey({
      db: dbOrError,
      organizationId,
      outletId,
      objectKey,
      actor: actorFromContext(c),
    })
    if (!updated) {
      await deleteLogoSafely({ storage, key: objectKey })
      return c.json(errorBody('not_found', 'Outlet tidak ditemukan'), 404)
    }
    if (updated.previousLogoObjectKey && updated.previousLogoObjectKey !== objectKey) {
      await deleteLogoSafely({ storage, key: updated.previousLogoObjectKey })
    }
    return c.json(updated.outlet)
  } catch (error) {
    await deleteLogoSafely({ storage, key: objectKey })
    throw error
  }
})

outletRoutes.get('/:outletId/logo', async (c) => {
  const dbOrError = requireDb(c)
  if (dbOrError instanceof Response) return dbOrError
  const organizationId = c.req.param('organizationId')!
  const outletId = c.req.param('outletId')
  if (!z.uuid().safeParse(outletId).success) {
    return c.json(errorBody('validation_error', 'outletId: uuid tidak valid'), 400)
  }

  const outlet = await findOutletById({ db: dbOrError, organizationId, outletId })
  if (!outlet?.logoObjectKey) {
    return c.json(errorBody('not_found', 'Logo outlet tidak ditemukan'), 404)
  }

  const storage = resolveAttachmentStorage(c.env, c.var.storage)
  if (!storage) {
    return c.json(errorBody('internal_error', 'Storage belum dikonfigurasi'), 503)
  }

  const file = await storage.get(outlet.logoObjectKey)
  if (!file) {
    return c.json(errorBody('not_found', 'Berkas logo tidak ditemukan'), 404)
  }

  return new Response(file.body, {
    status: 200,
    headers: {
      'Content-Type': file.contentType || 'image/webp',
      'Cache-Control': 'private, max-age=300',
    },
  })
})

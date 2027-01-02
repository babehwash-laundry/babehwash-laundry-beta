import {
  AVATAR_MAX_BYTES,
  BearerAuthorizationDTOSchema,
  MeResponseDTOSchema,
  mePath,
  type MeResponseDTO,
} from '@babehwash-laundry-beta/shared/auth'
import {
  ATTACHMENT_IMAGE_MIME_TYPES,
  UpdateProfileRequestBodyDTOSchema,
} from '@babehwash-laundry-beta/shared/contracts'
import { Hono, type Context } from 'hono'
import { invalidatePrincipalCache } from '../auth/jwt'
import { buildAvatarFields, type AppRepository, type UserAvatarRecord } from '../db/types'
import type { ApiEnv } from '../env'
import { RepositoryError, errorBody, formatZodError } from '../http/errors'
import {
  createAvatarObjectKey,
  resolveAttachmentStorage,
  type AttachmentStorage,
} from '../storage/r2'
import {
  AttachmentValidationError,
  detectAttachmentMimeType,
  isImageAttachmentMimeType,
  prepareAttachmentPayload,
} from '../storage/webp'
import { actorFromContext } from './core'

const AVATAR_MIME_ERROR = 'Format avatar harus JPEG, PNG, atau WebP'

function isAllowedAvatarMimeType(value: string): boolean {
  return (ATTACHMENT_IMAGE_MIME_TYPES as readonly string[]).includes(value)
}

async function authenticatePrincipal(
  c: Context<ApiEnv>,
): Promise<{ ok: true; principal: MeResponseDTO } | { ok: false; response: Response }> {
  const header = c.req.header('Authorization') ?? c.get('authorization')
  if (!header) {
    return {
      ok: false,
      response: c.json(errorBody('unauthorized', 'Header Authorization wajib'), 401),
    }
  }

  const parsed = BearerAuthorizationDTOSchema.safeParse(header)
  if (!parsed.success) {
    return {
      ok: false,
      response: c.json(errorBody('unauthorized', formatZodError(parsed.error)), 401),
    }
  }

  const token = parsed.data.replace(/^Bearer\s+/, '')
  const principal = await c.get('verifyAccessToken')(token)
  if (!principal) {
    return {
      ok: false,
      response: c.json(errorBody('unauthorized', 'Token tidak sah'), 401),
    }
  }

  c.set('principal', principal)
  return { ok: true, principal }
}

async function resolveMeContext(
  c: Context<ApiEnv>,
  options: { requireStorage: true },
): Promise<
  | {
      ok: true
      principal: MeResponseDTO
      repository: AppRepository
      storage: AttachmentStorage
    }
  | { ok: false; response: Response }
>
async function resolveMeContext(
  c: Context<ApiEnv>,
  options?: { requireStorage?: false },
): Promise<
  | {
      ok: true
      principal: MeResponseDTO
      repository: AppRepository
      storage: AttachmentStorage | null
    }
  | { ok: false; response: Response }
>
async function resolveMeContext(
  c: Context<ApiEnv>,
  options?: { requireStorage?: boolean },
): Promise<
  | {
      ok: true
      principal: MeResponseDTO
      repository: AppRepository
      storage: AttachmentStorage | null
    }
  | { ok: false; response: Response }
> {
  const auth = await authenticatePrincipal(c)
  if (!auth.ok) return auth

  const repository = c.var.repository
  if (!repository) {
    return {
      ok: false,
      response: c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503),
    }
  }

  const storage = resolveAttachmentStorage(c.env, c.var.storage)
  if (options?.requireStorage && !storage) {
    return {
      ok: false,
      response: c.json(errorBody('internal_error', 'Storage lampiran belum dikonfigurasi'), 503),
    }
  }

  return { ok: true, principal: auth.principal, repository, storage }
}

function toMeResponse({
  principal,
  record,
}: {
  principal: MeResponseDTO
  record: UserAvatarRecord
}): MeResponseDTO {
  return MeResponseDTOSchema.parse({
    user: {
      id: record.userId,
      email: record.email,
      fullName: record.fullName,
      ...buildAvatarFields({
        avatarPreset: record.avatarPreset,
        avatarObjectKey: record.avatarObjectKey,
      }),
    },
    memberships: principal.memberships,
    activeOrganizationId: principal.activeOrganizationId,
  })
}

async function deleteAvatarObjectSafely({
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
    console.error('[api] Failed to clean up avatar object in storage', error)
  }
}

async function parseAndPrepareAvatarUpload(c: Context<ApiEnv>): Promise<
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
      response: c.json(errorBody('validation_error', 'File avatar wajib diisi'), 400),
    }
  }
  if (uploaded.size === 0) {
    return {
      ok: false,
      response: c.json(errorBody('validation_error', 'File avatar kosong'), 400),
    }
  }
  if (uploaded.size > AVATAR_MAX_BYTES) {
    return {
      ok: false,
      response: c.json(errorBody('validation_error', 'Ukuran avatar melebihi 2 MB'), 400),
    }
  }

  const declaredMime = uploaded.type.trim().toLowerCase()
  if (declaredMime.length > 0 && !isAllowedAvatarMimeType(declaredMime)) {
    return {
      ok: false,
      response: c.json(errorBody('validation_error', AVATAR_MIME_ERROR), 400),
    }
  }

  const rawBytes = new Uint8Array(await uploaded.arrayBuffer())
  const detectedMime = detectAttachmentMimeType(rawBytes)
  if (!detectedMime || !isAllowedAvatarMimeType(detectedMime)) {
    return {
      ok: false,
      response: c.json(errorBody('validation_error', AVATAR_MIME_ERROR), 400),
    }
  }

  const rawFileName = uploaded.name.trim().split(/[/\\]/).pop()?.slice(0, 180) ?? 'avatar'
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

  if (!isImageAttachmentMimeType(prepared.mimeType) || prepared.sizeBytes > AVATAR_MAX_BYTES) {
    return {
      ok: false,
      response: c.json(errorBody('validation_error', AVATAR_MIME_ERROR), 400),
    }
  }

  return { ok: true, prepared }
}

export const meRoutes = new Hono<ApiEnv>()

meRoutes.get(mePath, async (c) => {
  const auth = await authenticatePrincipal(c)
  if (!auth.ok) return auth.response

  let memberships = auth.principal.memberships
  let setupPending: boolean | undefined
  const repository = c.var.repository
  if (repository) {
    try {
      const bindings = await repository.listMembershipOutletBindings(auth.principal.user.id)
      const outletByOrganizationId = new Map(
        bindings.map((binding) => [binding.organizationId, binding.outletId] as const),
      )
      memberships = auth.principal.memberships.map((membership) => ({
        ...membership,
        outletId: outletByOrganizationId.has(membership.organizationId)
          ? (outletByOrganizationId.get(membership.organizationId) ?? null)
          : (membership.outletId ?? null),
      }))
    } catch {
      // Fall back to principal memberships when enrichment is unavailable.
    }

    if (auth.principal.activeOrganizationId) {
      try {
        const pending = await repository.getOrganizationSetupPending(
          auth.principal.activeOrganizationId,
        )
        if (pending) {
          setupPending = true
        }
      } catch {
        // Fall back to omitting setupPending when enrichment is unavailable.
      }
    }
  }

  const body = MeResponseDTOSchema.safeParse({
    ...auth.principal,
    memberships,
    ...(setupPending ? { setupPending: true } : {}),
  })
  if (!body.success) {
    return c.json(errorBody('internal_error', 'Respons API tidak sesuai kontrak'), 500)
  }

  return c.json(body.data)
})

meRoutes.patch(mePath, async (c) => {
  const ctx = await resolveMeContext(c)
  if (!ctx.ok) return ctx.response

  let rawBody: unknown
  try {
    rawBody = await c.req.json()
  } catch {
    return c.json(errorBody('validation_error', 'JSON tidak valid'), 400)
  }

  const parsed = UpdateProfileRequestBodyDTOSchema.safeParse(rawBody)
  if (!parsed.success) {
    return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
  }

  const clearCustomAvatar = Boolean(parsed.data.avatarPreset)

  let updated
  try {
    updated = await ctx.repository.updateUserProfile(
      ctx.principal.user.id,
      {
        ...parsed.data,
        clearCustomAvatar,
      },
      actorFromContext(c),
    )
  } catch (error) {
    if (error instanceof RepositoryError) {
      return c.json(errorBody(error.code, error.message), error.code === 'not_found' ? 404 : 409)
    }
    throw error
  }

  if (!updated) {
    return c.json(errorBody('not_found', 'Pengguna tidak ditemukan'), 404)
  }

  if (clearCustomAvatar && updated.previousAvatarObjectKey) {
    await deleteAvatarObjectSafely({
      storage: ctx.storage,
      key: updated.previousAvatarObjectKey,
    })
  }

  invalidatePrincipalCache(ctx.principal.user.id)
  return c.json(toMeResponse({ principal: ctx.principal, record: updated.user }))
})

meRoutes.post(`${mePath}/avatar`, async (c) => {
  const ctx = await resolveMeContext(c, { requireStorage: true })
  if (!ctx.ok) return ctx.response

  const upload = await parseAndPrepareAvatarUpload(c)
  if (!upload.ok) return upload.response
  const { prepared } = upload

  const objectKey = createAvatarObjectKey({ userId: ctx.principal.user.id })
  await ctx.storage.put(objectKey, prepared.bytes, {
    contentType: prepared.mimeType,
    customMetadata: {
      userId: ctx.principal.user.id,
    },
  })

  let updated
  try {
    updated = await ctx.repository.setUserAvatarObjectKey(
      ctx.principal.user.id,
      objectKey,
      actorFromContext(c),
    )
  } catch (error) {
    await deleteAvatarObjectSafely({ storage: ctx.storage, key: objectKey })
    throw error
  }

  if (!updated) {
    await deleteAvatarObjectSafely({ storage: ctx.storage, key: objectKey })
    return c.json(errorBody('not_found', 'Pengguna tidak ditemukan'), 404)
  }

  if (updated.previousAvatarObjectKey && updated.previousAvatarObjectKey !== objectKey) {
    await deleteAvatarObjectSafely({
      storage: ctx.storage,
      key: updated.previousAvatarObjectKey,
    })
  }

  invalidatePrincipalCache(ctx.principal.user.id)
  return c.json(toMeResponse({ principal: ctx.principal, record: updated.user }))
})

meRoutes.delete(`${mePath}/avatar`, async (c) => {
  const ctx = await resolveMeContext(c, { requireStorage: true })
  if (!ctx.ok) return ctx.response

  const updated = await ctx.repository.setUserAvatarObjectKey(
    ctx.principal.user.id,
    null,
    actorFromContext(c),
  )
  if (!updated) {
    return c.json(errorBody('not_found', 'Pengguna tidak ditemukan'), 404)
  }

  await deleteAvatarObjectSafely({
    storage: ctx.storage,
    key: updated.previousAvatarObjectKey,
  })
  invalidatePrincipalCache(ctx.principal.user.id)
  return c.json(toMeResponse({ principal: ctx.principal, record: updated.user }))
})

meRoutes.get(`${mePath}/avatar`, async (c) => {
  const ctx = await resolveMeContext(c, { requireStorage: true })
  if (!ctx.ok) return ctx.response

  const record = await ctx.repository.getUserAvatar(ctx.principal.user.id)
  if (!record?.avatarObjectKey) {
    return c.json(errorBody('not_found', 'Avatar tidak ditemukan'), 404)
  }

  const stored = await ctx.storage.get(record.avatarObjectKey)
  if (!stored) {
    return c.json(errorBody('not_found', 'File avatar tidak ditemukan'), 404)
  }

  return new Response(stored.body, {
    status: 200,
    headers: {
      'Content-Type': 'image/webp',
      'Cache-Control': 'private, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
    },
  })
})

import {
  canSubmitPosOrder,
  type MeResponseDTO,
  type RoleDTO,
} from '@babehwash-laundry-beta/shared/auth'
import {
  ATTACHMENT_IMAGE_MIME_TYPES,
  ATTACHMENT_MAX_BYTES,
  CompleteDeliveryInputDTOSchema,
  DeliveryTaskListParamsDTOSchema,
  DeliveryTaskStatusDTOSchema,
  DeliveryTaskTypeDTOSchema,
} from '@babehwash-laundry-beta/shared/contracts'
import { Hono, type Context } from 'hono'
import { z } from 'zod/v4-mini'
import type { ApiEnv } from '../env'
import { RepositoryError, errorBody, formatZodError } from '../http/errors'
import { requireOrganizationRole } from '../middleware/auth'
import { createDrizzleDeliveriesRepository } from '../repositories/deliveries/drizzle'
import type {
  CreateDeliveryTaskInput,
  DeliveriesRepository,
  UpdateDeliveryTaskInput,
} from '../repositories/deliveries/types'
import {
  createAttachmentObjectKey,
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

const CreateDeliveryTaskBodyDTOSchema = z.object({
  outletId: z.uuid(),
  orderId: z.uuid(),
  taskType: DeliveryTaskTypeDTOSchema,
  courierUserId: z.optional(z.nullable(z.uuid())),
  address: z.optional(z.nullable(z.string().check(z.trim(), z.maxLength(500)))),
  codAmount: z.optional(z.nullable(z.number().check(z.int(), z.minimum(0)))),
  notes: z.optional(z.nullable(z.string().check(z.trim(), z.maxLength(1000)))),
})

const UpdateDeliveryTaskBodyDTOSchema = z.object({
  status: z.optional(DeliveryTaskStatusDTOSchema),
  courierUserId: z.optional(z.nullable(z.uuid())),
  address: z.optional(z.nullable(z.string().check(z.trim(), z.maxLength(500)))),
  codAmount: z.optional(z.nullable(z.number().check(z.int(), z.minimum(0)))),
  notes: z.optional(z.nullable(z.string().check(z.trim(), z.maxLength(1000)))),
  proofPhotoObjectKey: z.optional(z.nullable(z.string().check(z.trim(), z.minLength(1)))),
})

function resolveDeliveriesRepository(
  c: Context<ApiEnv>,
  injected?: DeliveriesRepository,
): DeliveriesRepository | null {
  if (injected) return injected
  const database = c.get('getDatabase')?.()
  if (!database) return null
  return createDrizzleDeliveriesRepository(database.db)
}

function activeMembershipRole(
  principal: MeResponseDTO | null | undefined,
  organizationId: string,
): RoleDTO | null {
  return (
    principal?.memberships.find((membership) => membership.organizationId === organizationId)
      ?.role ?? null
  )
}

function isAllowedProofMimeType(value: string): boolean {
  return (ATTACHMENT_IMAGE_MIME_TYPES as readonly string[]).includes(value)
}

async function deleteProofSafely({
  storage,
  key,
}: {
  storage: AttachmentStorage | null
  key: string | null
}) {
  if (!storage || !key) return
  try {
    await storage.delete(key)
  } catch (error) {
    console.error('[api] Failed to clean up delivery proof object', error)
  }
}

async function parseAndPrepareProofUpload(c: Context<ApiEnv>): Promise<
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
      response: c.json(errorBody('validation_error', 'File bukti serah-terima wajib diisi'), 400),
    }
  }
  if (uploaded.size === 0) {
    return {
      ok: false,
      response: c.json(errorBody('validation_error', 'File bukti serah-terima kosong'), 400),
    }
  }
  if (uploaded.size > ATTACHMENT_MAX_BYTES) {
    return {
      ok: false,
      response: c.json(
        errorBody('validation_error', 'Ukuran bukti serah-terima melebihi 2 MB'),
        400,
      ),
    }
  }

  const declaredMime = uploaded.type.trim().toLowerCase()
  if (declaredMime.length > 0 && !isAllowedProofMimeType(declaredMime)) {
    return {
      ok: false,
      response: c.json(
        errorBody('validation_error', 'Format bukti serah-terima harus JPEG, PNG, atau WebP'),
        400,
      ),
    }
  }

  const rawBytes = new Uint8Array(await uploaded.arrayBuffer())
  const detectedMime = detectAttachmentMimeType(rawBytes)
  if (!detectedMime || !isAllowedProofMimeType(detectedMime)) {
    return {
      ok: false,
      response: c.json(
        errorBody('validation_error', 'Format bukti serah-terima harus JPEG, PNG, atau WebP'),
        400,
      ),
    }
  }

  const rawFileName = uploaded.name.trim().split(/[/\\]/).pop()?.slice(0, 180) ?? 'delivery-proof'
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

  if (!isImageAttachmentMimeType(prepared.mimeType) || prepared.sizeBytes > ATTACHMENT_MAX_BYTES) {
    return {
      ok: false,
      response: c.json(
        errorBody('validation_error', 'Bukti serah-terima harus berupa gambar <= 2 MB'),
        400,
      ),
    }
  }

  return { ok: true, prepared }
}

export type DeliveriesRoutesOptions = {
  repository?: DeliveriesRepository
  storage?: AttachmentStorage
}

/** Courier delivery routes: task CRUD, status updates, proof upload, and COD completion. */
export function createDeliveriesRoutes(options?: DeliveriesRoutesOptions) {
  const routes = new Hono<ApiEnv>()

  const requireDeliveryRead = () =>
    requireOrganizationRole(['owner', 'admin', 'cashier', 'courier'], {
      forbiddenMessage: 'Anda tidak memiliki izin melihat tugas kurir',
    })

  const requireDeliveryWrite = () =>
    requireOrganizationRole(['owner', 'admin', 'cashier', 'courier'], {
      forbiddenMessage: 'Anda tidak memiliki izin mengubah tugas kurir',
    })

  routes.get('/deliveries', requireDeliveryRead(), async (c) => {
    const organizationId = c.req.param('organizationId')!
    const parsed = DeliveryTaskListParamsDTOSchema.safeParse(c.req.query())
    if (!parsed.success) {
      return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
    }

    const repository = resolveDeliveriesRepository(c, options?.repository)
    if (!repository) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    const page = await repository.listTasks({
      organizationId,
      params: parsed.data,
    })
    return c.json(page)
  })

  routes.get('/deliveries/:taskId', requireDeliveryRead(), async (c) => {
    const organizationId = c.req.param('organizationId')!
    const taskId = c.req.param('taskId')
    if (!z.uuid().safeParse(taskId).success) {
      return c.json(errorBody('validation_error', 'taskId: uuid tidak valid'), 400)
    }

    const repository = resolveDeliveriesRepository(c, options?.repository)
    if (!repository) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    const task = await repository.getTask({ organizationId, taskId })
    if (!task) {
      return c.json(errorBody('not_found', 'Tugas kurir tidak ditemukan'), 404)
    }
    return c.json(task)
  })

  routes.post('/deliveries', requireDeliveryWrite(), async (c) => {
    const organizationId = c.req.param('organizationId')!
    const role = activeMembershipRole(c.get('principal'), organizationId)
    if (!canSubmitPosOrder(role)) {
      return c.json(errorBody('forbidden', 'Anda tidak memiliki izin membuat tugas kurir'), 403)
    }

    const rawBody = await c.req.json().catch(() => null)
    const parsed = CreateDeliveryTaskBodyDTOSchema.safeParse(rawBody)
    if (!parsed.success) {
      return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
    }

    const repository = resolveDeliveriesRepository(c, options?.repository)
    if (!repository) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    try {
      const payload: CreateDeliveryTaskInput = parsed.data
      const created = await repository.createTask({
        organizationId,
        payload,
        actor: actorFromContext(c),
      })
      return c.json(created, 201)
    } catch (error) {
      if (error instanceof RepositoryError) {
        const status = error.code === 'not_found' ? 404 : 409
        return c.json(errorBody(error.code, error.message), status)
      }
      throw error
    }
  })

  routes.patch('/deliveries/:taskId', requireDeliveryWrite(), async (c) => {
    const organizationId = c.req.param('organizationId')!
    const taskId = c.req.param('taskId')
    if (!z.uuid().safeParse(taskId).success) {
      return c.json(errorBody('validation_error', 'taskId: uuid tidak valid'), 400)
    }

    const rawBody = await c.req.json().catch(() => null)
    const parsed = UpdateDeliveryTaskBodyDTOSchema.safeParse(rawBody)
    if (!parsed.success) {
      return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
    }

    // Completion with COD goes through the dedicated complete endpoint.
    if (parsed.data.status === 'completed') {
      return c.json(
        errorBody(
          'validation_error',
          'Gunakan POST /deliveries/:taskId/complete untuk menyelesaikan tugas',
        ),
        400,
      )
    }

    const repository = resolveDeliveriesRepository(c, options?.repository)
    if (!repository) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    try {
      const payload: UpdateDeliveryTaskInput = parsed.data
      const updated = await repository.updateTask({
        organizationId,
        taskId,
        payload,
        actor: actorFromContext(c),
      })
      return c.json(updated)
    } catch (error) {
      if (error instanceof RepositoryError) {
        const status = error.code === 'not_found' ? 404 : 409
        return c.json(errorBody(error.code, error.message), status)
      }
      throw error
    }
  })

  routes.post('/deliveries/:taskId/complete', requireDeliveryWrite(), async (c) => {
    const organizationId = c.req.param('organizationId')!
    const taskId = c.req.param('taskId')
    if (!z.uuid().safeParse(taskId).success) {
      return c.json(errorBody('validation_error', 'taskId: uuid tidak valid'), 400)
    }

    const rawBody = await c.req.json().catch(() => null)
    const parsed = CompleteDeliveryInputDTOSchema.safeParse(rawBody)
    if (!parsed.success) {
      return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
    }

    const repository = resolveDeliveriesRepository(c, options?.repository)
    if (!repository) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    try {
      const completed = await repository.completeTask({
        organizationId,
        taskId,
        payload: parsed.data,
        actor: actorFromContext(c),
      })
      return c.json(completed)
    } catch (error) {
      if (error instanceof RepositoryError) {
        const status = error.code === 'not_found' ? 404 : 409
        return c.json(errorBody(error.code, error.message), status)
      }
      throw error
    }
  })

  routes.post('/deliveries/:taskId/proof', requireDeliveryWrite(), async (c) => {
    const organizationId = c.req.param('organizationId')!
    const taskId = c.req.param('taskId')
    if (!z.uuid().safeParse(taskId).success) {
      return c.json(errorBody('validation_error', 'taskId: uuid tidak valid'), 400)
    }

    const repository = resolveDeliveriesRepository(c, options?.repository)
    if (!repository) {
      return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
    }

    const storage = options?.storage ?? resolveAttachmentStorage(c.env, c.var.storage)
    if (!storage) {
      return c.json(errorBody('internal_error', 'Storage lampiran belum dikonfigurasi'), 503)
    }

    const upload = await parseAndPrepareProofUpload(c)
    if (!upload.ok) return upload.response
    const { prepared } = upload

    const objectKey = createAttachmentObjectKey({
      organizationId,
      transactionId: taskId,
      mimeType: prepared.mimeType,
    })
    await storage.put(objectKey, prepared.bytes, {
      contentType: prepared.mimeType,
      customMetadata: {
        organizationId,
        deliveryTaskId: taskId,
      },
    })

    try {
      const updated = await repository.setProofPhoto({
        organizationId,
        taskId,
        proofPhotoObjectKey: objectKey,
        actor: actorFromContext(c),
      })
      return c.json(updated)
    } catch (error) {
      await deleteProofSafely({ storage, key: objectKey })
      if (error instanceof RepositoryError) {
        const status = error.code === 'not_found' ? 404 : 409
        return c.json(errorBody(error.code, error.message), status)
      }
      throw error
    }
  })

  return routes
}

export const deliveriesRoutes = createDeliveriesRoutes()

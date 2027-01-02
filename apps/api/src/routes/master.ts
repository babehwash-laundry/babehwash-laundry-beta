import {
  CreateItemCatalogInputDTOSchema,
  CreatePaymentMethodInputDTOSchema,
  CreatePerfumeInputDTOSchema,
  CreateServiceInputDTOSchema,
  CreateVoucherInputDTOSchema,
  PaginationParamsDTOSchema,
  PricingUnitDTOSchema,
  ProductionStageDTOSchema,
  VoucherTypeDTOSchema,
} from '@babehwash-laundry-beta/shared/contracts'
import { Hono, type Context } from 'hono'
import { z } from 'zod/v4-mini'
import type { Database } from '../db/client'
import type { ApiEnv } from '../env'
import { RepositoryError, errorBody, formatZodError } from '../http/errors'
import { requireOrganizationRole } from '../middleware/auth'
import {
  createItemCatalog,
  findItemCatalogById,
  findItemCatalogList,
  softDeleteItemCatalog,
  updateItemCatalog,
} from '../repositories/master/itemCatalog'
import {
  createPaymentMethod,
  findPaymentMethodById,
  findPaymentMethodList,
  softDeletePaymentMethod,
  updatePaymentMethod,
} from '../repositories/master/paymentMethods'
import {
  createPerfume,
  findPerfumeById,
  findPerfumeList,
  softDeletePerfume,
  updatePerfume,
} from '../repositories/master/perfumes'
import {
  createService,
  findServiceById,
  findServiceList,
  softDeleteService,
  updateService,
} from '../repositories/master/services'
import {
  createVoucher,
  findVoucherById,
  findVoucherList,
  softDeleteVoucher,
  updateVoucher,
} from '../repositories/master/vouchers'
import { actorFromContext } from './core'

const requireCoreDataWrite = requireOrganizationRole(['owner', 'admin'], {
  readOnlyAllowed: true,
  forbiddenMessage: 'Hanya owner/admin yang dapat mengubah data master',
})

const UpdateServiceInputDTOSchema = z
  .object({
    outletId: z.optional(z.nullable(z.uuid())),
    name: z.optional(z.string().check(z.trim(), z.minLength(1), z.maxLength(120))),
    code: z.optional(z.string().check(z.trim(), z.minLength(1), z.maxLength(32))),
    pricingUnit: z.optional(PricingUnitDTOSchema),
    unitPrice: z.optional(z.number().check(z.int(), z.minimum(0))),
    workflowSteps: z.optional(z.array(ProductionStageDTOSchema).check(z.minLength(1))),
    estimatedHours: z.optional(z.nullable(z.number().check(z.int(), z.minimum(0)))),
    termsAndConditions: z.optional(z.nullable(z.string().check(z.maxLength(4000)))),
    isActive: z.optional(z.boolean()),
  })
  .check(
    z.refine((value) => Object.values(value).some((fieldValue) => fieldValue !== undefined), {
      error: 'minimal satu field',
    }),
  )

const UpdatePerfumeInputDTOSchema = z
  .object({
    name: z.optional(z.string().check(z.trim(), z.minLength(1), z.maxLength(120))),
    code: z.optional(z.string().check(z.trim(), z.minLength(1), z.maxLength(32))),
    extraPrice: z.optional(z.number().check(z.int(), z.minimum(0))),
    isActive: z.optional(z.boolean()),
  })
  .check(
    z.refine((value) => Object.values(value).some((fieldValue) => fieldValue !== undefined), {
      error: 'minimal satu field',
    }),
  )

const UpdateItemCatalogInputDTOSchema = z
  .object({
    name: z.optional(z.string().check(z.trim(), z.minLength(1), z.maxLength(120))),
    sku: z.optional(z.string().check(z.trim(), z.minLength(1), z.maxLength(64))),
    category: z.optional(z.nullable(z.string().check(z.trim(), z.maxLength(64)))),
    isActive: z.optional(z.boolean()),
  })
  .check(
    z.refine((value) => Object.values(value).some((fieldValue) => fieldValue !== undefined), {
      error: 'minimal satu field',
    }),
  )

const UpdatePaymentMethodInputDTOSchema = z
  .object({
    name: z.optional(z.string().check(z.trim(), z.minLength(1), z.maxLength(80))),
    code: z.optional(z.string().check(z.trim(), z.minLength(1), z.maxLength(32))),
    isActive: z.optional(z.boolean()),
  })
  .check(
    z.refine((value) => Object.values(value).some((fieldValue) => fieldValue !== undefined), {
      error: 'minimal satu field',
    }),
  )

const UpdateVoucherInputDTOSchema = z
  .object({
    code: z.optional(z.string().check(z.trim(), z.minLength(1), z.maxLength(32))),
    name: z.optional(z.string().check(z.trim(), z.minLength(1), z.maxLength(120))),
    voucherType: z.optional(VoucherTypeDTOSchema),
    value: z.optional(z.number().check(z.int(), z.minimum(0))),
    minOrderAmount: z.optional(z.nullable(z.number().check(z.int(), z.minimum(0)))),
    maxDiscountAmount: z.optional(z.nullable(z.number().check(z.int(), z.minimum(0)))),
    validFrom: z.optional(z.nullable(z.string())),
    validTo: z.optional(z.nullable(z.string())),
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

function handleRepositoryError(c: Context<ApiEnv>, error: unknown) {
  if (error instanceof RepositoryError) {
    const status = error.code === 'conflict' ? 409 : error.code === 'not_found' ? 404 : 400
    return c.json(errorBody(error.code, error.message), status)
  }
  throw error
}

export const masterRoutes = new Hono<ApiEnv>()

masterRoutes.use('*', requireCoreDataWrite)

function registerCrudResource(options: {
  path: string
  idParam: string
  notFoundMessage: string
  createSchema: z.ZodMiniType
  updateSchema: z.ZodMiniType
  list: (input: {
    db: Database
    organizationId: string
    query: z.infer<typeof PaginationParamsDTOSchema>
    outletId?: string
  }) => Promise<unknown>
  getById: (input: { db: Database; organizationId: string; id: string }) => Promise<unknown | null>
  create: (input: {
    db: Database
    organizationId: string
    body: unknown
    actor: ReturnType<typeof actorFromContext>
  }) => Promise<unknown>
  update: (input: {
    db: Database
    organizationId: string
    id: string
    body: unknown
    actor: ReturnType<typeof actorFromContext>
  }) => Promise<unknown | null>
  remove: (input: {
    db: Database
    organizationId: string
    id: string
    actor: ReturnType<typeof actorFromContext>
  }) => Promise<'deleted' | 'missing' | 'conflict'>
  listSupportsOutletFilter?: boolean
}) {
  masterRoutes.get(`/${options.path}`, async (c) => {
    const dbOrError = requireDb(c)
    if (dbOrError instanceof Response) return dbOrError
    const organizationId = c.req.param('organizationId')!
    const parsed = PaginationParamsDTOSchema.safeParse(c.req.query())
    if (!parsed.success) {
      return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
    }
    const outletIdRaw = c.req.query('outletId')
    let outletId: string | undefined
    if (options.listSupportsOutletFilter && outletIdRaw) {
      if (!z.uuid().safeParse(outletIdRaw).success) {
        return c.json(errorBody('validation_error', 'outletId: uuid tidak valid'), 400)
      }
      outletId = outletIdRaw
    }
    const page = await options.list({
      db: dbOrError,
      organizationId,
      query: parsed.data,
      outletId,
    })
    return c.json(page)
  })

  masterRoutes.get(`/${options.path}/:${options.idParam}`, async (c) => {
    const dbOrError = requireDb(c)
    if (dbOrError instanceof Response) return dbOrError
    const organizationId = c.req.param('organizationId')!
    const id = c.req.param(options.idParam)
    if (!z.uuid().safeParse(id).success) {
      return c.json(errorBody('validation_error', `${options.idParam}: uuid tidak valid`), 400)
    }
    const row = await options.getById({ db: dbOrError, organizationId, id })
    if (!row) return c.json(errorBody('not_found', options.notFoundMessage), 404)
    return c.json(row)
  })

  masterRoutes.post(`/${options.path}`, async (c) => {
    const dbOrError = requireDb(c)
    if (dbOrError instanceof Response) return dbOrError
    const organizationId = c.req.param('organizationId')!
    const rawBody = await c.req.json().catch(() => null)
    const parsed = options.createSchema.safeParse(rawBody)
    if (!parsed.success) {
      return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
    }
    try {
      const created = await options.create({
        db: dbOrError,
        organizationId,
        body: parsed.data,
        actor: actorFromContext(c),
      })
      return c.json(created, 201)
    } catch (error) {
      return handleRepositoryError(c, error)
    }
  })

  masterRoutes.patch(`/${options.path}/:${options.idParam}`, async (c) => {
    const dbOrError = requireDb(c)
    if (dbOrError instanceof Response) return dbOrError
    const organizationId = c.req.param('organizationId')!
    const id = c.req.param(options.idParam)
    if (!z.uuid().safeParse(id).success) {
      return c.json(errorBody('validation_error', `${options.idParam}: uuid tidak valid`), 400)
    }
    const rawBody = await c.req.json().catch(() => null)
    const parsed = options.updateSchema.safeParse(rawBody)
    if (!parsed.success) {
      return c.json(errorBody('validation_error', formatZodError(parsed.error)), 400)
    }
    try {
      const updated = await options.update({
        db: dbOrError,
        organizationId,
        id,
        body: parsed.data,
        actor: actorFromContext(c),
      })
      if (!updated) return c.json(errorBody('not_found', options.notFoundMessage), 404)
      return c.json(updated)
    } catch (error) {
      return handleRepositoryError(c, error)
    }
  })

  masterRoutes.delete(`/${options.path}/:${options.idParam}`, async (c) => {
    const dbOrError = requireDb(c)
    if (dbOrError instanceof Response) return dbOrError
    const organizationId = c.req.param('organizationId')!
    const id = c.req.param(options.idParam)
    if (!z.uuid().safeParse(id).success) {
      return c.json(errorBody('validation_error', `${options.idParam}: uuid tidak valid`), 400)
    }
    const result = await options.remove({
      db: dbOrError,
      organizationId,
      id,
      actor: actorFromContext(c),
    })
    if (result === 'missing') {
      return c.json(errorBody('not_found', options.notFoundMessage), 404)
    }
    return c.json({ ok: true })
  })
}

registerCrudResource({
  path: 'services',
  idParam: 'serviceId',
  notFoundMessage: 'Layanan tidak ditemukan',
  createSchema: CreateServiceInputDTOSchema,
  updateSchema: UpdateServiceInputDTOSchema,
  listSupportsOutletFilter: true,
  list: ({ db, organizationId, query, outletId }) =>
    findServiceList({ db, organizationId, query, outletId }),
  getById: ({ db, organizationId, id }) => findServiceById({ db, organizationId, serviceId: id }),
  create: ({ db, organizationId, body, actor }) =>
    createService({
      db,
      organizationId,
      input: body as z.infer<typeof CreateServiceInputDTOSchema>,
      actor,
    }),
  update: ({ db, organizationId, id, body, actor }) =>
    updateService({
      db,
      organizationId,
      serviceId: id,
      input: body as z.infer<typeof UpdateServiceInputDTOSchema>,
      actor,
    }),
  remove: ({ db, organizationId, id, actor }) =>
    softDeleteService({ db, organizationId, serviceId: id, actor }),
})

registerCrudResource({
  path: 'perfumes',
  idParam: 'perfumeId',
  notFoundMessage: 'Parfum tidak ditemukan',
  createSchema: CreatePerfumeInputDTOSchema,
  updateSchema: UpdatePerfumeInputDTOSchema,
  list: ({ db, organizationId, query }) => findPerfumeList({ db, organizationId, query }),
  getById: ({ db, organizationId, id }) => findPerfumeById({ db, organizationId, perfumeId: id }),
  create: ({ db, organizationId, body, actor }) =>
    createPerfume({
      db,
      organizationId,
      input: body as z.infer<typeof CreatePerfumeInputDTOSchema>,
      actor,
    }),
  update: ({ db, organizationId, id, body, actor }) =>
    updatePerfume({
      db,
      organizationId,
      perfumeId: id,
      input: body as z.infer<typeof UpdatePerfumeInputDTOSchema>,
      actor,
    }),
  remove: ({ db, organizationId, id, actor }) =>
    softDeletePerfume({ db, organizationId, perfumeId: id, actor }),
})

registerCrudResource({
  path: 'item-catalog',
  idParam: 'itemCatalogId',
  notFoundMessage: 'Item katalog tidak ditemukan',
  createSchema: CreateItemCatalogInputDTOSchema,
  updateSchema: UpdateItemCatalogInputDTOSchema,
  list: ({ db, organizationId, query }) => findItemCatalogList({ db, organizationId, query }),
  getById: ({ db, organizationId, id }) =>
    findItemCatalogById({ db, organizationId, itemCatalogId: id }),
  create: ({ db, organizationId, body, actor }) =>
    createItemCatalog({
      db,
      organizationId,
      input: body as z.infer<typeof CreateItemCatalogInputDTOSchema>,
      actor,
    }),
  update: ({ db, organizationId, id, body, actor }) =>
    updateItemCatalog({
      db,
      organizationId,
      itemCatalogId: id,
      input: body as z.infer<typeof UpdateItemCatalogInputDTOSchema>,
      actor,
    }),
  remove: ({ db, organizationId, id, actor }) =>
    softDeleteItemCatalog({ db, organizationId, itemCatalogId: id, actor }),
})

registerCrudResource({
  path: 'payment-methods',
  idParam: 'paymentMethodId',
  notFoundMessage: 'Metode pembayaran tidak ditemukan',
  createSchema: CreatePaymentMethodInputDTOSchema,
  updateSchema: UpdatePaymentMethodInputDTOSchema,
  list: ({ db, organizationId, query }) => findPaymentMethodList({ db, organizationId, query }),
  getById: ({ db, organizationId, id }) =>
    findPaymentMethodById({ db, organizationId, paymentMethodId: id }),
  create: ({ db, organizationId, body, actor }) =>
    createPaymentMethod({
      db,
      organizationId,
      input: body as z.infer<typeof CreatePaymentMethodInputDTOSchema>,
      actor,
    }),
  update: ({ db, organizationId, id, body, actor }) =>
    updatePaymentMethod({
      db,
      organizationId,
      paymentMethodId: id,
      input: body as z.infer<typeof UpdatePaymentMethodInputDTOSchema>,
      actor,
    }),
  remove: ({ db, organizationId, id, actor }) =>
    softDeletePaymentMethod({ db, organizationId, paymentMethodId: id, actor }),
})

registerCrudResource({
  path: 'vouchers',
  idParam: 'voucherId',
  notFoundMessage: 'Voucher tidak ditemukan',
  createSchema: CreateVoucherInputDTOSchema,
  updateSchema: UpdateVoucherInputDTOSchema,
  list: ({ db, organizationId, query }) => findVoucherList({ db, organizationId, query }),
  getById: ({ db, organizationId, id }) => findVoucherById({ db, organizationId, voucherId: id }),
  create: ({ db, organizationId, body, actor }) =>
    createVoucher({
      db,
      organizationId,
      input: body as z.infer<typeof CreateVoucherInputDTOSchema>,
      actor,
    }),
  update: ({ db, organizationId, id, body, actor }) =>
    updateVoucher({
      db,
      organizationId,
      voucherId: id,
      input: body as z.infer<typeof UpdateVoucherInputDTOSchema>,
      actor,
    }),
  remove: ({ db, organizationId, id, actor }) =>
    softDeleteVoucher({ db, organizationId, voucherId: id, actor }),
})

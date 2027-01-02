import type {
  CreateServiceInputDTO,
  PaginationParamsDTO,
  ServiceDTO,
} from '@babehwash-laundry-beta/shared/contracts'
import type { AuditEntityTypeDTO } from '@babehwash-laundry-beta/shared/contracts'
import { and, asc, count, eq, ilike, isNull, or, type SQL } from 'drizzle-orm'
import type { Database } from '../../db/client'
import {
  actorUserIdOf,
  escapeLikePattern,
  throwIfConflictConstraint,
  totalOf,
  writeAuditLog,
} from '../../db/repository-helpers'
import { services } from '../../db/schema'
import type { AuditActor, DeleteResult } from '../../db/types'
import { RepositoryError } from '../../http/errors'
import { mapService } from './mapMaster'

export type ServicePage = {
  items: ServiceDTO[]
  page: number
  pageSize: number
  total: number
}

export type UpdateServiceInput = Partial<CreateServiceInputDTO>

function snapshot(service: ServiceDTO): Record<string, unknown> {
  return { ...service }
}

/** Builds WHERE predicates for service list queries; outlet filtering keeps global (`outlet_id IS NULL`) services visible. */
export function buildServiceListWhere({
  organizationId,
  search,
  outletId,
}: {
  organizationId: string
  search?: string | undefined
  outletId?: string | undefined
}): SQL | undefined {
  const filterList: SQL[] = [
    eq(services.organizationId, organizationId),
    isNull(services.deletedAt),
  ]
  if (outletId) {
    filterList.push(or(eq(services.outletId, outletId), isNull(services.outletId))!)
  }

  const trimmedSearch = search?.trim()
  if (trimmedSearch && trimmedSearch.length > 0) {
    const pattern = `%${escapeLikePattern(trimmedSearch)}%`
    filterList.push(or(ilike(services.name, pattern), ilike(services.code, pattern))!)
  }

  return and(...filterList)
}

/** Lists paginated laundry services with optional name/code search and outlet scope. */
export async function findServiceList({
  db,
  organizationId,
  query,
  outletId,
}: {
  db: Database
  organizationId: string
  query: PaginationParamsDTO
  outletId?: string | undefined
}): Promise<ServicePage> {
  const page = query.page
  const pageSize = query.pageSize
  const offset = (page - 1) * pageSize
  const where = buildServiceListWhere({
    organizationId,
    search: query.search,
    outletId,
  })
  const [rowList, countRowList] = await Promise.all([
    db.query.services.findMany({
      where,
      orderBy: [asc(services.name), asc(services.id)],
      limit: pageSize,
      offset,
    }),
    db.select({ total: count() }).from(services).where(where),
  ])

  return {
    items: rowList.map(mapService),
    page,
    pageSize,
    total: totalOf(countRowList),
  }
}

export async function findServiceById({
  db,
  organizationId,
  serviceId,
}: {
  db: Database
  organizationId: string
  serviceId: string
}): Promise<ServiceDTO | null> {
  const row = await db.query.services.findFirst({
    where: and(
      eq(services.organizationId, organizationId),
      eq(services.id, serviceId),
      isNull(services.deletedAt),
    ),
  })
  return row ? mapService(row) : null
}

export async function createService({
  db,
  organizationId,
  input,
  actor,
}: {
  db: Database
  organizationId: string
  input: CreateServiceInputDTO
  actor?: AuditActor | undefined
}): Promise<ServiceDTO> {
  const actorUserId = actorUserIdOf({ actor })
  return db.transaction(async (tx) => {
    try {
      const insertedList = await tx
        .insert(services)
        .values({
          organizationId,
          outletId: input.outletId ?? null,
          name: input.name.trim(),
          code: input.code.trim(),
          pricingUnit: input.pricingUnit,
          unitPrice: input.unitPrice,
          workflowSteps: input.workflowSteps,
          estimatedHours: input.estimatedHours ?? null,
          termsAndConditions: input.termsAndConditions?.trim() || null,
          isActive: input.isActive ?? true,
          createdBy: actorUserId,
          updatedBy: actorUserId,
        })
        .returning()
      const row = insertedList[0]
      if (!row) throw new RepositoryError('conflict', 'Layanan gagal disimpan')
      const created = mapService(row)
      await writeAuditLog({
        executor: tx,
        organizationId,
        actor,
        action: 'create',
        entityType: 'service' as AuditEntityTypeDTO,
        entityId: created.id,
        afterData: snapshot(created),
      })
      return created
    } catch (error) {
      return throwIfConflictConstraint({ error, message: 'Kode layanan sudah dipakai' })
    }
  })
}

export async function updateService({
  db,
  organizationId,
  serviceId,
  input,
  actor,
}: {
  db: Database
  organizationId: string
  serviceId: string
  input: UpdateServiceInput
  actor?: AuditActor | undefined
}): Promise<ServiceDTO | null> {
  const actorUserId = actorUserIdOf({ actor })
  return db.transaction(async (tx) => {
    const current = await tx.query.services.findFirst({
      where: and(
        eq(services.organizationId, organizationId),
        eq(services.id, serviceId),
        isNull(services.deletedAt),
      ),
    })
    if (!current) return null

    const patch: Partial<typeof services.$inferInsert> = { updatedBy: actorUserId }
    if (input.outletId !== undefined) patch.outletId = input.outletId
    if (input.name !== undefined) patch.name = input.name.trim()
    if (input.code !== undefined) patch.code = input.code.trim()
    if (input.pricingUnit !== undefined) patch.pricingUnit = input.pricingUnit
    if (input.unitPrice !== undefined) patch.unitPrice = input.unitPrice
    if (input.workflowSteps !== undefined) patch.workflowSteps = input.workflowSteps
    if (input.estimatedHours !== undefined) patch.estimatedHours = input.estimatedHours
    if (input.termsAndConditions !== undefined) {
      patch.termsAndConditions = input.termsAndConditions?.trim() || null
    }
    if (input.isActive !== undefined) patch.isActive = input.isActive

    try {
      const updatedList = await tx
        .update(services)
        .set(patch)
        .where(and(eq(services.organizationId, organizationId), eq(services.id, serviceId)))
        .returning()
      const row = updatedList[0]
      if (!row) return null
      const updated = mapService(row)
      await writeAuditLog({
        executor: tx,
        organizationId,
        actor,
        action: 'update',
        entityType: 'service' as AuditEntityTypeDTO,
        entityId: serviceId,
        beforeData: snapshot(mapService(current)),
        afterData: snapshot(updated),
      })
      return updated
    } catch (error) {
      return throwIfConflictConstraint({ error, message: 'Kode layanan sudah dipakai' })
    }
  })
}

export async function softDeleteService({
  db,
  organizationId,
  serviceId,
  actor,
}: {
  db: Database
  organizationId: string
  serviceId: string
  actor?: AuditActor | undefined
}): Promise<DeleteResult> {
  const actorUserId = actorUserIdOf({ actor })
  return db.transaction(async (tx) => {
    const current = await tx.query.services.findFirst({
      where: and(
        eq(services.organizationId, organizationId),
        eq(services.id, serviceId),
        isNull(services.deletedAt),
      ),
    })
    if (!current) return 'missing'

    const deletedList = await tx
      .update(services)
      .set({ deletedAt: new Date(), isActive: false, updatedBy: actorUserId })
      .where(and(eq(services.organizationId, organizationId), eq(services.id, serviceId)))
      .returning({ id: services.id })
    if (!deletedList[0]) return 'missing'

    await writeAuditLog({
      executor: tx,
      organizationId,
      actor,
      action: 'delete',
      entityType: 'service' as AuditEntityTypeDTO,
      entityId: serviceId,
      beforeData: snapshot(mapService(current)),
    })
    return 'deleted'
  })
}

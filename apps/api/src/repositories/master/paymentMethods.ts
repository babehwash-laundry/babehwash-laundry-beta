import type {
  CreatePaymentMethodInputDTO,
  PaginationParamsDTO,
  PaymentMethodDTO,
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
import { paymentMethods } from '../../db/schema'
import type { AuditActor, DeleteResult } from '../../db/types'
import { RepositoryError } from '../../http/errors'
import { mapPaymentMethod } from './mapMaster'

export type PaymentMethodPage = {
  items: PaymentMethodDTO[]
  page: number
  pageSize: number
  total: number
}

export type UpdatePaymentMethodInput = Partial<CreatePaymentMethodInputDTO>

function snapshot(method: PaymentMethodDTO): Record<string, unknown> {
  return { ...method }
}

export async function findPaymentMethodList({
  db,
  organizationId,
  query,
}: {
  db: Database
  organizationId: string
  query: PaginationParamsDTO
}): Promise<PaymentMethodPage> {
  const page = query.page
  const pageSize = query.pageSize
  const offset = (page - 1) * pageSize
  const filterList: SQL[] = [
    eq(paymentMethods.organizationId, organizationId),
    isNull(paymentMethods.deletedAt),
  ]
  const search = query.search?.trim()
  if (search && search.length > 0) {
    const pattern = `%${escapeLikePattern(search)}%`
    filterList.push(or(ilike(paymentMethods.name, pattern), ilike(paymentMethods.code, pattern))!)
  }
  const where = and(...filterList)
  const [rowList, countRowList] = await Promise.all([
    db.query.paymentMethods.findMany({
      where,
      orderBy: [asc(paymentMethods.name), asc(paymentMethods.id)],
      limit: pageSize,
      offset,
    }),
    db.select({ total: count() }).from(paymentMethods).where(where),
  ])
  return {
    items: rowList.map(mapPaymentMethod),
    page,
    pageSize,
    total: totalOf(countRowList),
  }
}

export async function findPaymentMethodById({
  db,
  organizationId,
  paymentMethodId,
}: {
  db: Database
  organizationId: string
  paymentMethodId: string
}): Promise<PaymentMethodDTO | null> {
  const row = await db.query.paymentMethods.findFirst({
    where: and(
      eq(paymentMethods.organizationId, organizationId),
      eq(paymentMethods.id, paymentMethodId),
      isNull(paymentMethods.deletedAt),
    ),
  })
  return row ? mapPaymentMethod(row) : null
}

export async function createPaymentMethod({
  db,
  organizationId,
  input,
  actor,
}: {
  db: Database
  organizationId: string
  input: CreatePaymentMethodInputDTO
  actor?: AuditActor | undefined
}): Promise<PaymentMethodDTO> {
  const actorUserId = actorUserIdOf({ actor })
  return db.transaction(async (tx) => {
    try {
      const insertedList = await tx
        .insert(paymentMethods)
        .values({
          organizationId,
          name: input.name.trim(),
          code: input.code.trim(),
          isActive: input.isActive ?? true,
          createdBy: actorUserId,
          updatedBy: actorUserId,
        })
        .returning()
      const row = insertedList[0]
      if (!row) throw new RepositoryError('conflict', 'Metode pembayaran gagal disimpan')
      const created = mapPaymentMethod(row)
      await writeAuditLog({
        executor: tx,
        organizationId,
        actor,
        action: 'create',
        entityType: 'payment_method' as AuditEntityTypeDTO,
        entityId: created.id,
        afterData: snapshot(created),
      })
      return created
    } catch (error) {
      return throwIfConflictConstraint({ error, message: 'Kode metode pembayaran sudah dipakai' })
    }
  })
}

export async function updatePaymentMethod({
  db,
  organizationId,
  paymentMethodId,
  input,
  actor,
}: {
  db: Database
  organizationId: string
  paymentMethodId: string
  input: UpdatePaymentMethodInput
  actor?: AuditActor | undefined
}): Promise<PaymentMethodDTO | null> {
  const actorUserId = actorUserIdOf({ actor })
  return db.transaction(async (tx) => {
    const current = await tx.query.paymentMethods.findFirst({
      where: and(
        eq(paymentMethods.organizationId, organizationId),
        eq(paymentMethods.id, paymentMethodId),
        isNull(paymentMethods.deletedAt),
      ),
    })
    if (!current) return null

    const patch: Partial<typeof paymentMethods.$inferInsert> = { updatedBy: actorUserId }
    if (input.name !== undefined) patch.name = input.name.trim()
    if (input.code !== undefined) patch.code = input.code.trim()
    if (input.isActive !== undefined) patch.isActive = input.isActive

    try {
      const updatedList = await tx
        .update(paymentMethods)
        .set(patch)
        .where(
          and(
            eq(paymentMethods.organizationId, organizationId),
            eq(paymentMethods.id, paymentMethodId),
          ),
        )
        .returning()
      const row = updatedList[0]
      if (!row) return null
      const updated = mapPaymentMethod(row)
      await writeAuditLog({
        executor: tx,
        organizationId,
        actor,
        action: 'update',
        entityType: 'payment_method' as AuditEntityTypeDTO,
        entityId: paymentMethodId,
        beforeData: snapshot(mapPaymentMethod(current)),
        afterData: snapshot(updated),
      })
      return updated
    } catch (error) {
      return throwIfConflictConstraint({ error, message: 'Kode metode pembayaran sudah dipakai' })
    }
  })
}

export async function softDeletePaymentMethod({
  db,
  organizationId,
  paymentMethodId,
  actor,
}: {
  db: Database
  organizationId: string
  paymentMethodId: string
  actor?: AuditActor | undefined
}): Promise<DeleteResult> {
  const actorUserId = actorUserIdOf({ actor })
  return db.transaction(async (tx) => {
    const current = await tx.query.paymentMethods.findFirst({
      where: and(
        eq(paymentMethods.organizationId, organizationId),
        eq(paymentMethods.id, paymentMethodId),
        isNull(paymentMethods.deletedAt),
      ),
    })
    if (!current) return 'missing'
    const deletedList = await tx
      .update(paymentMethods)
      .set({ deletedAt: new Date(), isActive: false, updatedBy: actorUserId })
      .where(
        and(
          eq(paymentMethods.organizationId, organizationId),
          eq(paymentMethods.id, paymentMethodId),
        ),
      )
      .returning({ id: paymentMethods.id })
    if (!deletedList[0]) return 'missing'
    await writeAuditLog({
      executor: tx,
      organizationId,
      actor,
      action: 'delete',
      entityType: 'payment_method' as AuditEntityTypeDTO,
      entityId: paymentMethodId,
      beforeData: snapshot(mapPaymentMethod(current)),
    })
    return 'deleted'
  })
}

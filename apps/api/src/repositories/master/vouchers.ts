import type {
  CreateVoucherInputDTO,
  PaginationParamsDTO,
  VoucherDTO,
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
import { vouchers } from '../../db/schema'
import type { AuditActor, DeleteResult } from '../../db/types'
import { RepositoryError } from '../../http/errors'
import { mapVoucher } from './mapMaster'

export type VoucherPage = {
  items: VoucherDTO[]
  page: number
  pageSize: number
  total: number
}

export type UpdateVoucherInput = Partial<CreateVoucherInputDTO>

function snapshot(voucher: VoucherDTO): Record<string, unknown> {
  return { ...voucher }
}

function parseOptionalDate(value: string | null | undefined): Date | null {
  if (value === undefined || value === null || value.trim().length === 0) return null
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) {
    throw new RepositoryError('conflict', 'Tanggal voucher tidak valid')
  }
  return parsed
}

export async function findVoucherList({
  db,
  organizationId,
  query,
}: {
  db: Database
  organizationId: string
  query: PaginationParamsDTO
}): Promise<VoucherPage> {
  const page = query.page
  const pageSize = query.pageSize
  const offset = (page - 1) * pageSize
  const filterList: SQL[] = [
    eq(vouchers.organizationId, organizationId),
    isNull(vouchers.deletedAt),
  ]
  const search = query.search?.trim()
  if (search && search.length > 0) {
    const pattern = `%${escapeLikePattern(search)}%`
    filterList.push(or(ilike(vouchers.name, pattern), ilike(vouchers.code, pattern))!)
  }
  const where = and(...filterList)
  const [rowList, countRowList] = await Promise.all([
    db.query.vouchers.findMany({
      where,
      orderBy: [asc(vouchers.code), asc(vouchers.id)],
      limit: pageSize,
      offset,
    }),
    db.select({ total: count() }).from(vouchers).where(where),
  ])
  return {
    items: rowList.map(mapVoucher),
    page,
    pageSize,
    total: totalOf(countRowList),
  }
}

export async function findVoucherById({
  db,
  organizationId,
  voucherId,
}: {
  db: Database
  organizationId: string
  voucherId: string
}): Promise<VoucherDTO | null> {
  const row = await db.query.vouchers.findFirst({
    where: and(
      eq(vouchers.organizationId, organizationId),
      eq(vouchers.id, voucherId),
      isNull(vouchers.deletedAt),
    ),
  })
  return row ? mapVoucher(row) : null
}

export async function createVoucher({
  db,
  organizationId,
  input,
  actor,
}: {
  db: Database
  organizationId: string
  input: CreateVoucherInputDTO
  actor?: AuditActor | undefined
}): Promise<VoucherDTO> {
  const actorUserId = actorUserIdOf({ actor })
  return db.transaction(async (tx) => {
    try {
      const insertedList = await tx
        .insert(vouchers)
        .values({
          organizationId,
          code: input.code.trim(),
          name: input.name.trim(),
          voucherType: input.voucherType,
          value: input.value,
          minOrderAmount: input.minOrderAmount ?? null,
          maxDiscountAmount: input.maxDiscountAmount ?? null,
          validFrom: parseOptionalDate(input.validFrom),
          validTo: parseOptionalDate(input.validTo),
          isActive: input.isActive ?? true,
          createdBy: actorUserId,
          updatedBy: actorUserId,
        })
        .returning()
      const row = insertedList[0]
      if (!row) throw new RepositoryError('conflict', 'Voucher gagal disimpan')
      const created = mapVoucher(row)
      await writeAuditLog({
        executor: tx,
        organizationId,
        actor,
        action: 'create',
        entityType: 'voucher' as AuditEntityTypeDTO,
        entityId: created.id,
        afterData: snapshot(created),
      })
      return created
    } catch (error) {
      if (error instanceof RepositoryError) throw error
      return throwIfConflictConstraint({ error, message: 'Kode voucher sudah dipakai' })
    }
  })
}

export async function updateVoucher({
  db,
  organizationId,
  voucherId,
  input,
  actor,
}: {
  db: Database
  organizationId: string
  voucherId: string
  input: UpdateVoucherInput
  actor?: AuditActor | undefined
}): Promise<VoucherDTO | null> {
  const actorUserId = actorUserIdOf({ actor })
  return db.transaction(async (tx) => {
    const current = await tx.query.vouchers.findFirst({
      where: and(
        eq(vouchers.organizationId, organizationId),
        eq(vouchers.id, voucherId),
        isNull(vouchers.deletedAt),
      ),
    })
    if (!current) return null

    const patch: Partial<typeof vouchers.$inferInsert> = { updatedBy: actorUserId }
    if (input.code !== undefined) patch.code = input.code.trim()
    if (input.name !== undefined) patch.name = input.name.trim()
    if (input.voucherType !== undefined) patch.voucherType = input.voucherType
    if (input.value !== undefined) patch.value = input.value
    if (input.minOrderAmount !== undefined) patch.minOrderAmount = input.minOrderAmount
    if (input.maxDiscountAmount !== undefined) patch.maxDiscountAmount = input.maxDiscountAmount
    if (input.validFrom !== undefined) patch.validFrom = parseOptionalDate(input.validFrom)
    if (input.validTo !== undefined) patch.validTo = parseOptionalDate(input.validTo)
    if (input.isActive !== undefined) patch.isActive = input.isActive

    try {
      const updatedList = await tx
        .update(vouchers)
        .set(patch)
        .where(and(eq(vouchers.organizationId, organizationId), eq(vouchers.id, voucherId)))
        .returning()
      const row = updatedList[0]
      if (!row) return null
      const updated = mapVoucher(row)
      await writeAuditLog({
        executor: tx,
        organizationId,
        actor,
        action: 'update',
        entityType: 'voucher' as AuditEntityTypeDTO,
        entityId: voucherId,
        beforeData: snapshot(mapVoucher(current)),
        afterData: snapshot(updated),
      })
      return updated
    } catch (error) {
      if (error instanceof RepositoryError) throw error
      return throwIfConflictConstraint({ error, message: 'Kode voucher sudah dipakai' })
    }
  })
}

export async function softDeleteVoucher({
  db,
  organizationId,
  voucherId,
  actor,
}: {
  db: Database
  organizationId: string
  voucherId: string
  actor?: AuditActor | undefined
}): Promise<DeleteResult> {
  const actorUserId = actorUserIdOf({ actor })
  return db.transaction(async (tx) => {
    const current = await tx.query.vouchers.findFirst({
      where: and(
        eq(vouchers.organizationId, organizationId),
        eq(vouchers.id, voucherId),
        isNull(vouchers.deletedAt),
      ),
    })
    if (!current) return 'missing'
    const deletedList = await tx
      .update(vouchers)
      .set({ deletedAt: new Date(), isActive: false, updatedBy: actorUserId })
      .where(and(eq(vouchers.organizationId, organizationId), eq(vouchers.id, voucherId)))
      .returning({ id: vouchers.id })
    if (!deletedList[0]) return 'missing'
    await writeAuditLog({
      executor: tx,
      organizationId,
      actor,
      action: 'delete',
      entityType: 'voucher' as AuditEntityTypeDTO,
      entityId: voucherId,
      beforeData: snapshot(mapVoucher(current)),
    })
    return 'deleted'
  })
}

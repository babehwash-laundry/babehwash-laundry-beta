import type { AuditEntityTypeDTO, OrderSummaryDTO } from '@babehwash-laundry-beta/shared/contracts'
import { and, count, desc, eq, ilike, isNull, or } from 'drizzle-orm'
import type { Database } from '../../db/client'
import {
  actorUserIdOf,
  escapeLikePattern,
  throwIfConflictConstraint,
  totalOf,
  writeAuditLog,
} from '../../db/repository-helpers'
import { customers, orders } from '../../db/schema'
import { isConstraintError } from '../../http/errors'
import { normalizeWhatsappNumber, toCustomerDto } from './toCustomerDto'
import { DomainError, type CustomerPage, type CustomersRepository } from './types'

const auditEntity = 'customer' as AuditEntityTypeDTO

export function createDrizzleCustomersRepository(db: Database): CustomersRepository {
  return {
    async listCustomers(organizationId, params) {
      const page = params.page
      const pageSize = params.pageSize
      const offset = (page - 1) * pageSize
      const filters = [eq(customers.organizationId, organizationId), isNull(customers.deletedAt)]

      if (params.outletId) {
        filters.push(eq(customers.outletId, params.outletId))
      }

      if (params.search?.trim()) {
        const pattern = `%${escapeLikePattern(params.search.trim())}%`
        filters.push(
          or(ilike(customers.fullName, pattern), ilike(customers.whatsappNumber, pattern))!,
        )
      }

      const whereClause = and(...filters)
      const [totalRowList, rowList] = await Promise.all([
        db.select({ total: count() }).from(customers).where(whereClause),
        db.query.customers.findMany({
          where: whereClause,
          orderBy: [desc(customers.createdAt), desc(customers.id)],
          limit: pageSize,
          offset,
        }),
      ])

      return {
        items: rowList.map(toCustomerDto),
        page,
        pageSize,
        total: totalOf(totalRowList),
      } satisfies CustomerPage
    },

    async getCustomer(organizationId, customerId) {
      const row = await db.query.customers.findFirst({
        where: and(
          eq(customers.id, customerId),
          eq(customers.organizationId, organizationId),
          isNull(customers.deletedAt),
        ),
      })
      return row ? toCustomerDto(row) : null
    },

    async createCustomer(organizationId, input, actor) {
      const fullName = input.fullName.trim()
      const whatsappNumber = normalizeWhatsappNumber(input.whatsappNumber)
      const actorUserId = actorUserIdOf({ actor })

      try {
        return await db.transaction(async (tx) => {
          const insertedList = await tx
            .insert(customers)
            .values({
              organizationId,
              outletId: input.outletId ?? null,
              fullName,
              whatsappNumber,
              address: input.address?.trim() || null,
              notes: input.notes?.trim() || null,
              createdBy: actorUserId,
              updatedBy: actorUserId,
            })
            .returning()
          const row = insertedList[0]
          if (!row) throw new DomainError('conflict', 'Pelanggan gagal disimpan')

          const dto = toCustomerDto(row)
          await writeAuditLog({
            executor: tx,
            organizationId,
            actor,
            action: 'create',
            entityType: auditEntity,
            entityId: dto.id,
            afterData: { ...dto },
          })
          return dto
        })
      } catch (error) {
        if (error instanceof DomainError) throw error
        if (isConstraintError(error, '23505')) {
          throw new DomainError('conflict', 'Nomor WhatsApp sudah terdaftar')
        }
        return throwIfConflictConstraint({ error, message: 'Pelanggan gagal disimpan' })
      }
    },

    async updateCustomer(organizationId, customerId, input, actor) {
      const actorUserId = actorUserIdOf({ actor })

      try {
        return await db.transaction(async (tx) => {
          const before = await tx.query.customers.findFirst({
            where: and(
              eq(customers.id, customerId),
              eq(customers.organizationId, organizationId),
              isNull(customers.deletedAt),
            ),
          })
          if (!before) return null

          const patch: Partial<typeof customers.$inferInsert> = {
            updatedBy: actorUserId,
          }
          if (input.outletId !== undefined) patch.outletId = input.outletId
          if (input.fullName !== undefined) patch.fullName = input.fullName.trim()
          if (input.whatsappNumber !== undefined) {
            patch.whatsappNumber = normalizeWhatsappNumber(input.whatsappNumber)
          }
          if (input.address !== undefined) {
            patch.address = input.address?.trim() || null
          }
          if (input.notes !== undefined) {
            patch.notes = input.notes?.trim() || null
          }

          const updatedList = await tx
            .update(customers)
            .set(patch)
            .where(and(eq(customers.id, customerId), eq(customers.organizationId, organizationId)))
            .returning()
          const row = updatedList[0]
          if (!row) return null

          const dto = toCustomerDto(row)
          await writeAuditLog({
            executor: tx,
            organizationId,
            actor,
            action: 'update',
            entityType: auditEntity,
            entityId: dto.id,
            beforeData: { ...toCustomerDto(before) },
            afterData: { ...dto },
          })
          return dto
        })
      } catch (error) {
        if (isConstraintError(error, '23505')) {
          throw new DomainError('conflict', 'Nomor WhatsApp sudah terdaftar')
        }
        throw error
      }
    },

    async deleteCustomer(organizationId, customerId, actor) {
      try {
        return await db.transaction(async (tx) => {
          const before = await tx.query.customers.findFirst({
            where: and(
              eq(customers.id, customerId),
              eq(customers.organizationId, organizationId),
              isNull(customers.deletedAt),
            ),
          })
          if (!before) return 'missing'

          await tx
            .update(customers)
            .set({
              deletedAt: new Date(),
              updatedBy: actorUserIdOf({ actor }),
            })
            .where(eq(customers.id, customerId))

          await writeAuditLog({
            executor: tx,
            organizationId,
            actor,
            action: 'delete',
            entityType: auditEntity,
            entityId: customerId,
            beforeData: { ...toCustomerDto(before) },
          })
          return 'deleted'
        })
      } catch (error) {
        if (isConstraintError(error, '23503')) return 'conflict'
        throw error
      }
    },

    async listCustomerOrders(organizationId, customerId, params) {
      const existing = await db.query.customers.findFirst({
        where: and(
          eq(customers.id, customerId),
          eq(customers.organizationId, organizationId),
          isNull(customers.deletedAt),
        ),
        columns: { id: true },
      })
      if (!existing) {
        throw new DomainError('not_found', 'Pelanggan tidak ditemukan')
      }

      const page = params.page
      const pageSize = params.pageSize
      const offset = (page - 1) * pageSize
      const whereClause = and(
        eq(orders.organizationId, organizationId),
        eq(orders.customerId, customerId),
        isNull(orders.deletedAt),
      )

      const [totalRowList, rowList] = await Promise.all([
        db.select({ total: count() }).from(orders).where(whereClause),
        db.query.orders.findMany({
          where: whereClause,
          with: {
            customer: {
              columns: { fullName: true, whatsappNumber: true },
            },
          },
          orderBy: [desc(orders.createdAt), desc(orders.id)],
          limit: pageSize,
          offset,
        }),
      ])

      const items: OrderSummaryDTO[] = rowList.map((row) => ({
        id: row.id,
        outletId: row.outletId,
        orderNumber: row.orderNumber,
        status: row.status,
        paymentStatus: row.paymentStatus,
        customerName: row.customer?.fullName ?? '',
        customerWhatsapp: row.customer?.whatsappNumber ?? '',
        total: row.total,
        paidAmount: row.paidAmount,
        createdAt: row.createdAt.toISOString(),
      }))

      return { items, page, pageSize, total: totalOf(totalRowList) }
    },
  }
}

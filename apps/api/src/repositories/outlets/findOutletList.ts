import type { OutletDTO, PaginationParamsDTO } from '@babehwash-laundry-beta/shared/contracts'
import { and, asc, count, eq, ilike, isNull, or, type SQL } from 'drizzle-orm'
import type { Database } from '../../db/client'
import { escapeLikePattern, totalOf } from '../../db/repository-helpers'
import { outlets } from '../../db/schema'
import { mapOutlet } from './mapOutlet'

export type OutletPage = {
  items: OutletDTO[]
  page: number
  pageSize: number
  total: number
}

/** Lists paginated outlets for an organization with optional search on name/code. */
export async function findOutletList({
  db,
  organizationId,
  query,
}: {
  db: Database
  organizationId: string
  query: PaginationParamsDTO
}): Promise<OutletPage> {
  const page = query.page
  const pageSize = query.pageSize
  const offset = (page - 1) * pageSize
  const filterList: SQL[] = [eq(outlets.organizationId, organizationId), isNull(outlets.deletedAt)]

  const search = query.search?.trim()
  if (search && search.length > 0) {
    const pattern = `%${escapeLikePattern(search)}%`
    filterList.push(or(ilike(outlets.name, pattern), ilike(outlets.code, pattern))!)
  }

  const where = and(...filterList)
  const [rowList, countRowList] = await Promise.all([
    db.query.outlets.findMany({
      where,
      orderBy: [asc(outlets.name), asc(outlets.id)],
      limit: pageSize,
      offset,
    }),
    db.select({ total: count() }).from(outlets).where(where),
  ])

  return {
    items: rowList.map(mapOutlet),
    page,
    pageSize,
    total: totalOf(countRowList),
  }
}

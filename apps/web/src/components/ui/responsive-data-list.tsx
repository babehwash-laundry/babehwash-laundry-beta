import { Fragment, type ComponentProps, type ReactNode } from 'react'
import { Card } from '@/components/ui/card'
import { TablePaginationFooter } from '@/components/ui/pagination'
import { Table, TableBody, TableHeader } from '@/components/ui/table'
import { cn } from '@/lib/utils'

export type ResponsiveDataListProps<T> = {
  items: readonly T[]
  getKey: (item: T) => string
  desktopTableHeader: ReactNode
  renderDesktopRow: (item: T) => ReactNode
  renderMobileCard: (item: T) => ReactNode
  pagination?: Omit<ComponentProps<typeof TablePaginationFooter>, 'className'>
  desktopCardClassName?: string
}

export function ResponsiveDataList<T>({
  items,
  getKey,
  desktopTableHeader,
  renderDesktopRow,
  renderMobileCard,
  pagination,
  desktopCardClassName,
}: ResponsiveDataListProps<T>) {
  const desktopPagination = pagination ? <TablePaginationFooter {...pagination} /> : null
  const mobilePagination = pagination ? (
    <Card className="overflow-hidden md:hidden">
      <TablePaginationFooter {...pagination} />
    </Card>
  ) : null

  return (
    <>
      <Card className={cn('hidden min-w-0 overflow-hidden md:block', desktopCardClassName)}>
        <Table>
          <TableHeader>{desktopTableHeader}</TableHeader>
          <TableBody>
            {items.map((item) => (
              <Fragment key={getKey(item)}>{renderDesktopRow(item)}</Fragment>
            ))}
          </TableBody>
        </Table>
        {desktopPagination}
      </Card>

      <div className="flex flex-col gap-3 md:hidden">
        {items.map((item) => (
          <Fragment key={getKey(item)}>{renderMobileCard(item)}</Fragment>
        ))}
      </div>

      {mobilePagination}
    </>
  )
}

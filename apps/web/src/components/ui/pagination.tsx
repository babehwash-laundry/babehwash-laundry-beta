import { mergeProps } from '@base-ui/react/merge-props'
import { useRender } from '@base-ui/react/use-render'
import { ChevronLeftIcon, ChevronRightIcon, MoreHorizontalIcon } from 'lucide-react'
import { useId, useMemo, type ComponentProps } from 'react'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { cn } from '@/lib/utils'

export const DEFAULT_PAGE_SIZE = 10
export const DEFAULT_PAGE_SIZE_OPTIONS = [10, 20, 50, 100] as const

export type PaginationRangeItem = number | 'ellipsis'

export type PaginateItemsResult<T> = {
  items: T[]
  page: number
  pageSize: number
  totalPages: number
  startIndex: number
  endIndex: number
  total: number
}

function normalizePositiveInt(value: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback
  const floored = Math.floor(value)
  return floored > 0 ? floored : fallback
}

/**
 * Slices an item list for the requested 1-based page and page size, clamping
 * out-of-range page numbers and computing 1-based display indices.
 */
export function paginateItems<T>(
  entryList: readonly T[],
  page: number,
  pageSize: number,
): PaginateItemsResult<T> {
  const total = entryList.length
  const safePageSize = normalizePositiveInt(pageSize, DEFAULT_PAGE_SIZE)
  const totalPages = total === 0 ? 1 : Math.ceil(total / safePageSize)
  const requestedPage = Number.isFinite(page) ? Math.floor(page) : 1
  const safePage = Math.min(Math.max(1, requestedPage), totalPages)

  if (total === 0) {
    return {
      items: [],
      page: 1,
      pageSize: safePageSize,
      totalPages: 1,
      startIndex: 0,
      endIndex: 0,
      total: 0,
    }
  }

  const offset = (safePage - 1) * safePageSize
  const sliced = entryList.slice(offset, offset + safePageSize)

  return {
    items: sliced,
    page: safePage,
    pageSize: safePageSize,
    totalPages,
    startIndex: offset + 1,
    endIndex: offset + sliced.length,
    total,
  }
}

/**
 * Computes compact page button slots with `'ellipsis'` markers for large page counts.
 */
export function getPaginationRange(
  currentPage: number,
  totalPages: number,
): Array<PaginationRangeItem> {
  if (!Number.isFinite(totalPages) || Math.floor(totalPages) <= 0) {
    return []
  }

  const safeTotalPages = Math.floor(totalPages)
  const safeCurrentPage = Math.min(
    Math.max(1, Number.isFinite(currentPage) ? Math.floor(currentPage) : 1),
    safeTotalPages,
  )

  if (safeTotalPages <= 7) {
    return Array.from({ length: safeTotalPages }, (_, index) => index + 1)
  }

  if (safeCurrentPage <= 4) {
    return safeCurrentPage === 4
      ? [1, 2, 3, 4, 5, 'ellipsis', safeTotalPages]
      : [1, 2, 3, 4, 'ellipsis', safeTotalPages]
  }

  if (safeCurrentPage >= safeTotalPages - 3) {
    return safeCurrentPage === safeTotalPages - 3
      ? [
          1,
          'ellipsis',
          safeTotalPages - 4,
          safeTotalPages - 3,
          safeTotalPages - 2,
          safeTotalPages - 1,
          safeTotalPages,
        ]
      : [1, 'ellipsis', safeTotalPages - 3, safeTotalPages - 2, safeTotalPages - 1, safeTotalPages]
  }

  return [
    1,
    'ellipsis',
    safeCurrentPage - 1,
    safeCurrentPage,
    safeCurrentPage + 1,
    'ellipsis',
    safeTotalPages,
  ]
}

export function Pagination({ className, ...props }: ComponentProps<'nav'>) {
  return (
    <nav
      role="navigation"
      aria-label="Paginasi"
      data-slot="pagination"
      className={cn('mx-auto flex w-full justify-center', className)}
      {...props}
    />
  )
}

export function PaginationContent({ className, ...props }: ComponentProps<'ul'>) {
  return (
    <ul
      data-slot="pagination-content"
      className={cn('flex flex-row flex-wrap items-center gap-1', className)}
      {...props}
    />
  )
}

export function PaginationItem({ className, ...props }: ComponentProps<'li'>) {
  return <li data-slot="pagination-item" className={className} {...props} />
}

export type PaginationLinkProps = {
  isActive?: boolean
  size?: 'icon' | 'default'
  disabled?: boolean
  render?: useRender.RenderProp
  href?: string
  target?: string
  rel?: string
} & ComponentProps<'button'>

function buildPaginationLinkClasses(
  size: 'icon' | 'default',
  isActive: boolean,
  disabled: boolean,
  className?: string,
): string {
  return cn(
    'inline-flex cursor-pointer items-center justify-center rounded-lg text-sm whitespace-nowrap tabular-nums transition-all focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none',
    size === 'icon' ? 'h-9 min-w-9 px-2.5' : 'h-9 px-3',
    isActive
      ? 'border border-input bg-card bg-secondary font-semibold text-secondary-foreground shadow-xs'
      : 'font-medium text-muted-foreground hover:bg-muted/60 hover:text-foreground',
    disabled && 'pointer-events-none opacity-50',
    className,
  )
}

export function PaginationLink({
  className,
  isActive = false,
  size = 'icon',
  disabled = false,
  render,
  href,
  type = 'button',
  ...props
}: PaginationLinkProps) {
  const classes = buildPaginationLinkClasses(size, isActive, disabled, className)
  const sharedProps = {
    'data-slot': 'pagination-link',
    'data-active': isActive || undefined,
    'aria-current': isActive ? ('page' as const) : undefined,
    'aria-disabled': disabled || undefined,
    className: classes,
  }

  const rendered = useRender({
    enabled: Boolean(render),
    render,
    props: mergeProps<'a'>(
      sharedProps as ComponentProps<'a'>,
      props as unknown as ComponentProps<'a'>,
    ),
  })

  if (rendered) {
    return rendered
  }

  if (href !== undefined) {
    const anchorProps = props as unknown as ComponentProps<'a'>
    return (
      <a
        {...sharedProps}
        href={disabled ? undefined : href}
        tabIndex={disabled ? -1 : anchorProps.tabIndex}
        {...anchorProps}
      />
    )
  }

  return <button type={type} disabled={disabled} {...sharedProps} {...props} />
}

export type PaginationPreviousProps = PaginationLinkProps

export function PaginationPrevious({ className, children, ...props }: PaginationPreviousProps) {
  const labelNode = children ?? <span>Sebelumnya</span>

  return (
    <PaginationLink
      aria-label="Halaman sebelumnya"
      size="default"
      className={cn(
        'gap-1 border border-input bg-card text-foreground shadow-xs hover:border-foreground/30 hover:bg-accent hover:text-accent-foreground',
        className,
      )}
      {...props}
    >
      <ChevronLeftIcon className="size-4" aria-hidden="true" />
      {labelNode}
    </PaginationLink>
  )
}

export type PaginationNextProps = PaginationLinkProps

export function PaginationNext({ className, children, ...props }: PaginationNextProps) {
  const labelNode = children ?? <span>Berikutnya</span>

  return (
    <PaginationLink
      aria-label="Halaman berikutnya"
      size="default"
      className={cn(
        'gap-1 border border-input bg-card text-foreground shadow-xs hover:border-foreground/30 hover:bg-accent hover:text-accent-foreground',
        className,
      )}
      {...props}
    >
      {labelNode}
      <ChevronRightIcon className="size-4" aria-hidden="true" />
    </PaginationLink>
  )
}

export type PaginationEllipsisProps = ComponentProps<'span'>

export function PaginationEllipsis({ className, ...props }: PaginationEllipsisProps) {
  return (
    <span
      aria-hidden="true"
      data-slot="pagination-ellipsis"
      className={cn(
        'inline-flex h-9 min-w-9 items-center justify-center text-muted-foreground',
        className,
      )}
      {...props}
    >
      <MoreHorizontalIcon className="size-4" aria-hidden="true" />
      <span className="sr-only">Halaman lainnya</span>
    </span>
  )
}

export type TablePaginationFooterProps = {
  page: number
  pageSize: number
  total: number
  onPageChange: (page: number) => void
  onPageSizeChange: (pageSize: number) => void
  pageSizeOptions?: readonly number[]
  itemLabel?: string
  ariaLabel?: string
  className?: string
}

/**
 * Full-width table footer with Indonesian item summary, rows-per-page selector,
 * and compact pagination controls.
 */
export function TablePaginationFooter({
  page,
  pageSize,
  total,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = DEFAULT_PAGE_SIZE_OPTIONS,
  itemLabel = 'data',
  ariaLabel = 'Paginasi tabel',
  className,
}: TablePaginationFooterProps) {
  const selectId = useId()
  const safeTotal = Number.isFinite(total) && total > 0 ? Math.floor(total) : 0
  const safePageSize = normalizePositiveInt(pageSize, DEFAULT_PAGE_SIZE)
  const totalPages = safeTotal === 0 ? 1 : Math.ceil(safeTotal / safePageSize)
  const currentPage = Math.min(
    Math.max(1, Number.isFinite(page) ? Math.floor(page) : 1),
    totalPages,
  )
  const startIndex = safeTotal === 0 ? 0 : (currentPage - 1) * safePageSize + 1
  const endIndex = safeTotal === 0 ? 0 : Math.min(currentPage * safePageSize, safeTotal)

  const range = getPaginationRange(currentPage, totalPages)
  const isFirstPage = currentPage <= 1
  const isLastPage = currentPage >= totalPages
  const pageSizeOptionList = useMemo(
    () =>
      pageSizeOptions.map((option) => ({
        label: `${option} baris`,
        value: String(option),
      })),
    [pageSizeOptions],
  )
  const summaryText =
    safeTotal === 0
      ? `Menampilkan 0 ${itemLabel}`
      : `Menampilkan ${startIndex} hingga ${endIndex} dari ${safeTotal} ${itemLabel}`
  const paginationEntriesContent = range.map((pageEntry, index) => {
    if (pageEntry === 'ellipsis') {
      return (
        <PaginationItem key={`ellipsis-${index}`}>
          <PaginationEllipsis />
        </PaginationItem>
      )
    }

    return (
      <PaginationItem key={pageEntry}>
        <PaginationLink
          isActive={pageEntry === currentPage}
          aria-label={`Halaman ${pageEntry}`}
          onClick={() => {
            if (pageEntry !== currentPage) onPageChange(pageEntry)
          }}
        >
          {pageEntry}
        </PaginationLink>
      </PaginationItem>
    )
  })

  return (
    <div
      data-slot="table-pagination-footer"
      className={cn(
        'flex flex-col gap-3 border-t border-border bg-card px-4 py-3 lg:flex-row lg:items-center lg:justify-between',
        className,
      )}
    >
      <p className="shrink-0 text-sm text-muted-foreground tabular-nums">{summaryText}</p>

      <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
        <div className="flex shrink-0 items-center gap-2">
          <label
            htmlFor={selectId}
            className="text-sm font-medium whitespace-nowrap text-muted-foreground"
          >
            Baris per halaman
          </label>
          <Select
            items={pageSizeOptionList}
            value={String(safePageSize)}
            onValueChange={(next) => {
              if (next !== null) onPageSizeChange(Number(next))
            }}
          >
            <SelectTrigger id={selectId} size="sm" aria-label="Baris per halaman">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {pageSizeOptionList.map((sizeOption) => (
                <SelectItem key={sizeOption.value} value={sizeOption.value}>
                  {sizeOption.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <Pagination aria-label={ariaLabel} className="mx-0 w-auto">
          <PaginationContent>
            <PaginationItem>
              <PaginationPrevious
                disabled={isFirstPage}
                onClick={() => {
                  if (!isFirstPage) onPageChange(currentPage - 1)
                }}
              />
            </PaginationItem>

            {paginationEntriesContent}

            <PaginationItem>
              <PaginationNext
                disabled={isLastPage}
                onClick={() => {
                  if (!isLastPage) onPageChange(currentPage + 1)
                }}
              />
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      </div>
    </div>
  )
}

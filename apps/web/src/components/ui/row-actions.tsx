import { EyeIcon, PencilIcon, Trash2Icon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

export type RowActionButtonsProps = {
  itemName: string
  size?: 'desktop' | 'mobile'
  onView?: () => void
  onEdit?: () => void
  onDelete?: () => void
  extraActions?: ReactNode
  className?: string
}

/**
 * Standardized row action buttons (View, Edit, Delete, and optional extra actions)
 * with tooltips and descriptive aria-labels.
 */
export function RowActionButtons({
  itemName,
  size = 'desktop',
  onView,
  onEdit,
  onDelete,
  extraActions,
  className,
}: RowActionButtonsProps) {
  const buttonSizeClassName = size === 'mobile' ? 'size-11' : 'size-9 rounded-tactile'

  const viewButton = onView ? (
    <Tooltip content="Lihat">
      <Button
        type="button"
        variant="outline"
        size="icon"
        aria-label={`Lihat ${itemName}`}
        className={buttonSizeClassName}
        onClick={onView}
      >
        <EyeIcon className="size-4" aria-hidden="true" />
      </Button>
    </Tooltip>
  ) : null

  const editButton = onEdit ? (
    <Tooltip content="Ubah">
      <Button
        type="button"
        variant="outline"
        size="icon"
        aria-label={`Ubah ${itemName}`}
        className={buttonSizeClassName}
        onClick={onEdit}
      >
        <PencilIcon className="size-4" aria-hidden="true" />
      </Button>
    </Tooltip>
  ) : null

  const deleteButton = onDelete ? (
    <Tooltip content="Hapus">
      <Button
        type="button"
        variant="outline"
        size="icon"
        aria-label={`Hapus ${itemName}`}
        className={cn(
          buttonSizeClassName,
          'text-destructive hover:border-destructive/40 hover:text-destructive',
        )}
        onClick={onDelete}
      >
        <Trash2Icon className="size-4" aria-hidden="true" />
      </Button>
    </Tooltip>
  ) : null

  return (
    <div className={cn('inline-flex items-center justify-end gap-1.5', className)}>
      {extraActions}
      {viewButton}
      {editButton}
      {deleteButton}
    </div>
  )
}

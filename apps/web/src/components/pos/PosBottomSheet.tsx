import type { ReactNode } from 'react'
import { FormDrawer } from '@/components/ui/drawer'

export type PosBottomSheetProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  children?: ReactNode
  footer?: ReactNode
  className?: string
}

/** Mobile-first bottom sheet (right drawer on desktop/tablet) used by POS for cart summary and quick forms. */
export function PosBottomSheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  className,
}: PosBottomSheetProps) {
  return (
    <FormDrawer
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      footer={footer}
      className={className}
      side="responsive"
      size="md"
    >
      {children}
    </FormDrawer>
  )
}

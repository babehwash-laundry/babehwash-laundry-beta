import { useId } from 'react'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'

/** Compact active/inactive status pill for master data rows. */
export function ActiveStatus({ active }: { active: boolean }) {
  if (active) {
    return <Badge variant="income">Aktif</Badge>
  }
  return <Badge variant="muted">Nonaktif</Badge>
}

export type ActiveStatusToggleProps = {
  active: boolean
  onCheckedChange: (next: boolean) => void
  disabled?: boolean
  pending?: boolean
  ariaLabel: string
  className?: string
  showLabel?: boolean
}

/** Inline active/inactive switch for master data table cells and mobile cards. */
export function ActiveStatusToggle({
  active,
  onCheckedChange,
  disabled = false,
  pending = false,
  ariaLabel,
  className,
  showLabel = true,
}: ActiveStatusToggleProps) {
  return (
    <div
      data-slot="active-status-toggle"
      className={cn('inline-flex min-h-11 items-center gap-2 py-2', className)}
      onClick={(event) => event.stopPropagation()}
    >
      <Switch
        size="sm"
        checked={active}
        disabled={disabled || pending}
        aria-label={ariaLabel}
        aria-busy={pending || undefined}
        onCheckedChange={onCheckedChange}
      />
      {showLabel ? (
        <span
          className={cn(
            'text-sm font-medium whitespace-nowrap',
            active ? 'text-income' : 'text-muted-foreground',
          )}
        >
          {active ? 'Aktif' : 'Nonaktif'}
        </span>
      ) : null}
    </div>
  )
}

export type ActiveStatusFieldProps = {
  id?: string
  label: string
  description?: string
  checked: boolean
  onCheckedChange: (next: boolean) => void
  disabled?: boolean
  className?: string
}

/** Tactile horizontal switch row for master data create/edit forms. */
export function ActiveStatusField({
  id,
  label,
  description,
  checked,
  onCheckedChange,
  disabled = false,
  className,
}: ActiveStatusFieldProps) {
  const generatedId = useId()
  const switchId = id ?? generatedId

  return (
    <div
      data-slot="active-status-field"
      className={cn(
        'flex min-h-11 items-center justify-between gap-4 rounded-xl bg-muted/30 px-3.5 py-2.5 ring-1 ring-foreground/8',
        className,
      )}
    >
      <label htmlFor={switchId} className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-sm font-medium text-foreground">{label}</span>
        {description ? <span className="text-sm text-muted-foreground">{description}</span> : null}
      </label>
      <Switch
        id={switchId}
        checked={checked}
        disabled={disabled}
        onCheckedChange={onCheckedChange}
      />
    </div>
  )
}

import { cloneElement, isValidElement, useId, type ReactElement, type ReactNode } from 'react'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

type ControlProps = {
  id?: string
  'aria-required'?: boolean
  'aria-invalid'?: boolean
  'aria-describedby'?: string
}

const LABELABLE_TAGS = new Set(['input', 'select', 'textarea', 'button'])

function childAcceptsFieldId(child: ReactElement<ControlProps>): boolean {
  if (typeof child.type !== 'string') return true
  return LABELABLE_TAGS.has(child.type)
}

export type FormFieldProps = {
  label: string
  htmlFor?: string
  required?: boolean
  helperText?: string
  error?: string
  className?: string
  children: ReactElement<ControlProps> | ReactNode
}

export function FormField({
  label,
  htmlFor,
  required = false,
  helperText,
  error,
  className,
  children,
}: FormFieldProps) {
  const generatedId = useId()
  const fieldId = htmlFor ?? generatedId
  const helperId = helperText ? `${fieldId}-helper` : undefined
  const errorId = error ? `${fieldId}-error` : undefined
  const describedBy = [helperId, errorId].filter(Boolean).join(' ') || undefined

  const control =
    isValidElement<ControlProps>(children) && childAcceptsFieldId(children)
      ? cloneElement(children, {
          id: children.props.id ?? fieldId,
          'aria-required': required ? true : children.props['aria-required'],
          'aria-invalid': error ? true : children.props['aria-invalid'],
          'aria-describedby':
            [children.props['aria-describedby'], describedBy].filter(Boolean).join(' ') ||
            undefined,
        })
      : children

  const helperNode = helperText ? (
    <p id={helperId} className="text-sm font-medium text-muted-foreground">
      {helperText}
    </p>
  ) : null
  const errorNode = error ? (
    <p id={errorId} className="text-sm font-medium text-destructive" role="alert">
      {error}
    </p>
  ) : null

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <Label htmlFor={fieldId} required={required}>
        {label}
      </Label>
      {control}
      {helperNode}
      {errorNode}
    </div>
  )
}

export type FormErrorAlertProps = {
  message: string | null | undefined
  className?: string
}

/**
 * Accessible form-level error alert banner that renders nothing when message is empty.
 */
export function FormErrorAlert({ message, className }: FormErrorAlertProps) {
  if (!message) return null

  return (
    <div
      role="alert"
      className={cn(
        'rounded-xl border border-destructive/30 bg-destructive-soft px-3.5 py-2.5 text-sm font-medium text-destructive',
        className,
      )}
    >
      {message}
    </div>
  )
}

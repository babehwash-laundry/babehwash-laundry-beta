import { EyeIcon, EyeOffIcon } from 'lucide-react'
import { useState } from 'react'
import { Input, type InputProps } from '@/components/ui/input'
import { cn } from '@/lib/utils'

export type PasswordInputProps = Omit<InputProps, 'type'> & {
  isPasswordVisible?: boolean
  onTogglePasswordVisibility?: () => void
}

/** Password input with an accessible visibility toggle button. */
export function PasswordInput({
  isPasswordVisible,
  onTogglePasswordVisibility,
  className,
  disabled,
  ...props
}: PasswordInputProps) {
  const [internalVisible, setInternalVisible] = useState(false)
  const visible = isPasswordVisible ?? internalVisible
  const togglePasswordVisibility =
    onTogglePasswordVisibility ?? (() => setInternalVisible((prev) => !prev))

  const toggleIcon = visible ? (
    <EyeOffIcon className="size-4" aria-hidden="true" />
  ) : (
    <EyeIcon className="size-4" aria-hidden="true" />
  )

  return (
    <div className="relative">
      <Input
        type={visible ? 'text' : 'password'}
        disabled={disabled}
        className={cn('pr-11', className)}
        {...props}
      />
      <button
        type="button"
        disabled={disabled}
        aria-label={visible ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
        aria-pressed={visible}
        className="absolute inset-y-0 right-0 flex w-11 cursor-pointer items-center justify-center rounded-r-xl text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
        onClick={togglePasswordVisibility}
      >
        {toggleIcon}
      </button>
    </div>
  )
}

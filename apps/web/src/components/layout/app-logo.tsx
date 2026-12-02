import { cn } from '@/lib/utils'

const sizeMap = {
  sm: 'size-7 rounded-lg text-xs',
  md: 'size-9 rounded-xl text-sm',
  lg: 'size-11 rounded-2xl text-base',
} as const

export function AppLogoMark({
  size = 'md',
  className,
}: {
  size?: keyof typeof sizeMap
  className?: string
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex shrink-0 items-center justify-center bg-primary font-display font-extrabold text-primary-foreground shadow-xs',
        sizeMap[size],
        className,
      )}
    >
      {'Babehwash Laundry Beta'.slice(0, 1).toUpperCase()}
    </span>
  )
}

import { Building2Icon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { getOutletLogo } from '@/services/outlets/get'
import { cn } from '@/lib/utils'

export type OutletLogoThumbProps = {
  outletId: string
  organizationId: string | null
  hasLogo: boolean
  className?: string
}

/** Loads outlet logo blob into an object URL for list/detail thumbnails. */
export function OutletLogoThumb({
  outletId,
  organizationId,
  hasLogo,
  className,
}: OutletLogoThumbProps) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null)

  useEffect(() => {
    if (!hasLogo) return

    let cancelled = false
    let createdUrl: string | null = null

    void getOutletLogo({ outletId, organizationId })
      .then((blob) => {
        if (cancelled) return
        createdUrl = URL.createObjectURL(blob)
        setObjectUrl(createdUrl)
      })
      .catch(() => {
        /* keep placeholder */
      })

    return () => {
      cancelled = true
      if (createdUrl) URL.revokeObjectURL(createdUrl)
    }
  }, [hasLogo, outletId, organizationId])

  if (!hasLogo || !objectUrl) {
    return (
      <div
        className={cn(
          'flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground',
          className,
        )}
      >
        <Building2Icon className="size-4" aria-hidden="true" />
      </div>
    )
  }

  return (
    <img
      src={objectUrl}
      alt=""
      className={cn('size-10 shrink-0 rounded-xl object-cover ring-1 ring-foreground/8', className)}
    />
  )
}

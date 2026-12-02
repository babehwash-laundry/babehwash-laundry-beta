import { avatarPresetPath, type AvatarPresetIdDTO } from '@babehwash-laundry-beta/shared/auth'
import { useEffect, useState } from 'react'
import { initials } from '@/lib/access'
import { getApiBaseUrl } from '@/lib/api'
import { cn } from '@/lib/utils'
import { sessionStore } from '@/stores/session'

export type UserAvatarSize = 'sm' | 'md' | 'lg' | 'xl'

export type UserAvatarProps = {
  avatarUrl?: string | null
  avatarPreset?: AvatarPresetIdDTO | null
  hasCustomAvatar?: boolean
  fullName?: string | null
  email?: string | null
  size?: UserAvatarSize
  className?: string
}

const SIZE_CLASSES: Record<UserAvatarSize, string> = {
  sm: 'size-8 text-xs',
  md: 'size-9 text-sm',
  lg: 'size-12 text-base',
  xl: 'size-20 text-xl',
}

function isProtectedAvatarRoute(url: string): boolean {
  return url.startsWith('/me/avatar') || url.startsWith('/organizations/')
}

export function UserAvatar({
  avatarUrl,
  avatarPreset,
  hasCustomAvatar = false,
  fullName = null,
  email = null,
  size = 'md',
  className,
}: UserAvatarProps) {
  const normalizedUrl = avatarUrl?.trim() ? avatarUrl.trim() : null
  const isProtected = normalizedUrl !== null && isProtectedAvatarRoute(normalizedUrl)

  const [fetched, setFetched] = useState<{ url: string; objectUrl: string } | null>(null)
  const [failedSrc, setFailedSrc] = useState<string | null>(null)

  useEffect(() => {
    if (!normalizedUrl || !isProtected) {
      return
    }

    const token = sessionStore.current.peek()?.accessToken
    if (!token) {
      return
    }

    const controller = new AbortController()
    let createdUrl: string | null = null
    let active = true

    void (async () => {
      try {
        const response = await fetch(`${getApiBaseUrl()}${normalizedUrl}`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
          signal: controller.signal,
        })
        if (!response.ok) {
          if (active) setFetched(null)
          return
        }
        const blob = await response.blob()
        if (!active || controller.signal.aborted) return
        createdUrl = URL.createObjectURL(blob)
        setFetched({ url: normalizedUrl, objectUrl: createdUrl })
      } catch {
        if (active && !controller.signal.aborted) {
          setFetched(null)
        }
      }
    })()

    return () => {
      active = false
      controller.abort()
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl)
      }
    }
  }, [normalizedUrl, isProtected])

  const objectUrl = isProtected && fetched?.url === normalizedUrl ? fetched.objectUrl : null
  const presetSrc = avatarPreset ? avatarPresetPath(avatarPreset) : null

  let resolvedSrc: string | null = null
  if (isProtected) {
    resolvedSrc = objectUrl ?? (!hasCustomAvatar ? presetSrc : null) ?? presetSrc
  } else if (normalizedUrl) {
    resolvedSrc = normalizedUrl
  } else if (presetSrc) {
    resolvedSrc = presetSrc
  }

  const imgFailed = resolvedSrc !== null && failedSrc === resolvedSrc
  const displayName = fullName?.trim() || email?.trim() || 'Pengguna'
  const fallbackInitials = initials(fullName, email ?? '')

  const avatarContent =
    resolvedSrc && !imgFailed ? (
      <img
        src={resolvedSrc}
        alt={displayName}
        className="size-full object-cover"
        onError={() => {
          if (isProtected && resolvedSrc === objectUrl && presetSrc && resolvedSrc !== presetSrc) {
            setFetched(null)
            return
          }
          setFailedSrc(resolvedSrc)
        }}
      />
    ) : (
      <span aria-hidden="true">{fallbackInitials}</span>
    )

  return (
    <span
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-accent font-semibold text-accent-foreground ring-1 ring-border/70 select-none',
        SIZE_CLASSES[size],
        className,
      )}
    >
      {avatarContent}
    </span>
  )
}

import { useSelector } from '@legendapp/state/react'
import { HeadContent, Outlet, Scripts, createRootRouteWithContext } from '@tanstack/react-router'
import type { ErrorComponentProps } from '@tanstack/react-router'
import type { QueryClient } from '@tanstack/react-query'
import { useEffect, type ReactNode } from 'react'
import { ERROR_ACTIONS, ErrorPage, resolveErrorStatus } from '@/components/layout/error-page'
import { PageNavigationIsland } from '@/components/layout/page-navigation-island'
import { DEFAULT_LOCALE } from '@babehwash-laundry-beta/shared/locale'
import { Toaster } from '@/components/ui/toast'
import { readStoredTheme } from '@/lib/theme'
import { cn } from '@/lib/utils'
import { uiStore } from '@/stores/ui'
import appCss from '@/styles/app.css?url'

export const Route = createRootRouteWithContext<{
  queryClient: QueryClient
}>()({
  head: () => {
    return {
      meta: [
        { charSet: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { title: 'Babehwash Laundry Beta' },
        { name: 'description', content: 'Babehwash Laundry Beta web application' },
      ],
      links: [
        { rel: 'stylesheet', href: appCss },
        { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
      ],
    }
  },
  shellComponent: RootDocument,
  component: RootComponent,
  notFoundComponent: NotFound,
  errorComponent: RootError,
})

function RootComponent() {
  return (
    <>
      <PageNavigationIsland />
      <Outlet />
      <Toaster />
    </>
  )
}

function RootDocument({ children }: { children: ReactNode }) {
  const theme = useSelector(uiStore.theme)

  useEffect(() => {
    if (typeof window === 'undefined') return
    const savedTheme = readStoredTheme(window.localStorage)
    if (savedTheme) {
      uiStore.theme.set(savedTheme)
    }
  }, [])

  return (
    <html lang={DEFAULT_LOCALE.split('-')[0]} className={cn(theme === 'dark' && 'dark')}>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  )
}

function NotFound() {
  return <ErrorPage status={404} />
}

function RootError({ error, reset }: ErrorComponentProps) {
  const status = resolveErrorStatus(error, 500)
  const primaryAction =
    status === 401
      ? { label: ERROR_ACTIONS.backToLogin, to: '/login', variant: 'primary' as const }
      : status === 403
        ? { label: ERROR_ACTIONS.backToHome, to: '/', variant: 'primary' as const }
        : { label: ERROR_ACTIONS.retry, onClick: reset, variant: 'primary' as const }
  const secondaryAction =
    status === 403
      ? null
      : { label: ERROR_ACTIONS.backToHome, to: '/', variant: 'secondary' as const }
  const detail = import.meta.env.DEV
    ? error instanceof Error
      ? error.message
      : String(error)
    : null

  return (
    <ErrorPage
      status={status}
      primaryAction={primaryAction}
      secondaryAction={secondaryAction}
      detail={detail}
    />
  )
}

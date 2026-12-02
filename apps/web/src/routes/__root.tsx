import { useSelector } from '@legendapp/state/react'
import {
  HeadContent,
  Link,
  Outlet,
  Scripts,
  createRootRouteWithContext,
} from '@tanstack/react-router'
import type { ErrorComponentProps } from '@tanstack/react-router'
import type { QueryClient } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { PageNavigationIsland } from '@/components/layout/page-navigation-island'
import { DEFAULT_LOCALE } from '@babehwash-laundry-beta/shared/locale'
import { Toaster } from '@/components/ui/toast'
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
  return (
    <main className="mx-auto flex min-h-svh max-w-lg flex-col justify-center bg-background px-4 py-10 text-foreground">
      <section className="rounded-[28px] border border-border bg-card p-6 text-card-foreground sm:p-8">
        <h1 className="font-display text-2xl font-bold tracking-[-0.02em] text-foreground">
          Halaman tidak ditemukan
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Halaman yang Anda buka tidak tersedia.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex h-11 cursor-pointer items-center justify-center rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 active:scale-[0.98]"
          >
            Kembali ke dasbor
          </Link>
        </div>
      </section>
    </main>
  )
}

function RootError({ error, reset }: ErrorComponentProps) {
  const showDetail = import.meta.env.DEV
  return (
    <main className="mx-auto flex min-h-svh max-w-lg flex-col justify-center bg-background px-4 py-10 text-foreground">
      <section
        role="alert"
        className="rounded-[28px] border border-border bg-card p-6 text-card-foreground sm:p-8"
      >
        <h1 className="font-display text-2xl font-bold tracking-[-0.02em] text-foreground">
          Terjadi kesalahan
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Terjadi masalah tak terduga. Silakan coba lagi atau kembali ke beranda.
        </p>
        {showDetail ? (
          <pre className="mt-4 overflow-auto rounded-xl bg-muted p-3 text-xs">
            {error instanceof Error ? error.message : String(error)}
          </pre>
        ) : null}
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={reset}
            className="inline-flex h-11 cursor-pointer items-center justify-center rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 active:scale-[0.98]"
          >
            Coba lagi
          </button>
          <Link
            to="/"
            className="inline-flex h-11 cursor-pointer items-center justify-center rounded-full border border-border px-6 text-sm font-semibold transition-colors hover:bg-muted active:scale-[0.98]"
          >
            Kembali ke beranda
          </Link>
        </div>
      </section>
    </main>
  )
}

/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string
  /** UI locale for auth pages: `id` (default) or `en`. */
  readonly VITE_APP_LOCALE?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

declare module 'cloudflare:workers' {
  export const env: {
    API?: {
      fetch: typeof fetch
    }
    /** Optional API origin override for same-origin `/api/*` proxy & SSR outside Service Binding. */
    API_ORIGIN?: string
    [key: string]: unknown
  }
}

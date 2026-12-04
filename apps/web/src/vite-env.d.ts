/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

declare module 'cloudflare:workers' {
  export const env: {
    API?: {
      fetch: typeof fetch
    }
    /** Server-only Supabase project URL for BFF Auth REST (not VITE_). */
    SUPABASE_URL?: string
    /** Server-only publishable key for BFF Auth REST (not VITE_). */
    SUPABASE_PUBLISHABLE_KEY?: string
    [key: string]: unknown
  }
}

import type { SupabaseClient } from '@supabase/supabase-js'
import { getSupabasePublishableKey, hasSupabaseConfig } from './public-env'

let clientPromise: Promise<SupabaseClient | null> | null = null

export function getSupabase(): Promise<SupabaseClient | null> {
  if (clientPromise) return clientPromise

  const url = import.meta.env.VITE_SUPABASE_URL
  const key = getSupabasePublishableKey()
  if (!hasSupabaseConfig() || !url || !key) {
    clientPromise = Promise.resolve(null)
    return clientPromise
  }

  clientPromise = import('@supabase/supabase-js')
    .then(({ createClient }) =>
      createClient(url, key, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      }),
    )
    .catch((error) => {
      clientPromise = null
      throw error
    })

  return clientPromise
}

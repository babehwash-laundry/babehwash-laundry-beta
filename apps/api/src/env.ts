import type { MeResponseDTO, RoleDTO } from '@babehwash-laundry-beta/shared/auth'
import type { createDatabase } from './db/client'
import type { AppRepository } from './db/types'
import type { AttachmentStorage } from './storage/r2'

export type ApiEnv = {
  Bindings: {
    WEB_ORIGIN?: string
    /** API error message locale: `id` (default) or `en`. */
    APP_LOCALE?: string
    /** API timezone (preset: `Asia/Jakarta`). */
    APP_TIMEZONE?: string
    DATABASE_URL?: string
    SUPABASE_URL?: string
    /** Supabase publishable key for Auth REST (`/auth/*`). Set via Worker secret / `.dev.vars`. */
    SUPABASE_PUBLISHABLE_KEY?: string
    /** Enables Google OAuth start (`/auth/oauth/google/start`): `true` | `false` (default `false`). */
    OAUTH_GOOGLE_ENABLED?: string | boolean
    SUPABASE_JWT_AUD?: string
    SUPABASE_JWT_ISSUER?: string
    HYPERDRIVE?: {
      connectionString: string
    }
    RESEND_API_KEY?: string
    MAIL_FROM?: string
    /**
     * Fonnte WhatsApp gateway token. Optional for unit tests and dry-run;
     * required when sending real WhatsApp notifications.
     */
    FONNTE_TOKEN?: string
    UPLOADS_BUCKET?: R2Bucket
    RECEIPTS_BUCKET?: R2Bucket
    IMAGES?: ImagesBinding
    /** Local `.dev.vars` only. Do not set in `wrangler.jsonc`. */
    ENVIRONMENT?: string
  }
  Variables: {
    authorization: string | null
    principal: MeResponseDTO | null
    organizationRole: RoleDTO | null
    verifyAccessToken: (token: string) => Promise<MeResponseDTO | null>
    getDatabase: () => ReturnType<typeof createDatabase> | null
    repository: AppRepository
    storage?: AttachmentStorage
  }
}

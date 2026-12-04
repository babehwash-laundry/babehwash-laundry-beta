import { createFileRoute } from '@tanstack/react-router'
import { handleGoogleOAuthStart } from '@/server/auth/handlers'

export const Route = createFileRoute('/api/auth/oauth/google/start')({
  server: {
    handlers: {
      GET: handleGoogleOAuthStart,
    },
  },
})

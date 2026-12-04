import { createFileRoute } from '@tanstack/react-router'
import { handleAuthUserPatch } from '@/server/auth/handlers'

export const Route = createFileRoute('/api/auth/user')({
  server: {
    handlers: {
      PATCH: handleAuthUserPatch,
    },
  },
})

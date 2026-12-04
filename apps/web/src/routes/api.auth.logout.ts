import { createFileRoute } from '@tanstack/react-router'
import { handleAuthLogout } from '@/server/auth/handlers'

export const Route = createFileRoute('/api/auth/logout')({
  server: {
    handlers: {
      POST: handleAuthLogout,
    },
  },
})

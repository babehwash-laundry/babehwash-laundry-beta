import { createFileRoute } from '@tanstack/react-router'
import { handleAuthRefresh } from '@/server/auth/handlers'

export const Route = createFileRoute('/api/auth/refresh')({
  server: {
    handlers: {
      POST: handleAuthRefresh,
    },
  },
})

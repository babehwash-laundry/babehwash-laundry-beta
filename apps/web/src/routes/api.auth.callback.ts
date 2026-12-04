import { createFileRoute } from '@tanstack/react-router'
import { handleAuthCallback } from '@/server/auth/handlers'

export const Route = createFileRoute('/api/auth/callback')({
  server: {
    handlers: {
      GET: handleAuthCallback,
    },
  },
})

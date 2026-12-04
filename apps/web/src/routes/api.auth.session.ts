import { createFileRoute } from '@tanstack/react-router'
import { handleAuthSession } from '@/server/auth/handlers'

export const Route = createFileRoute('/api/auth/session')({
  server: {
    handlers: {
      GET: handleAuthSession,
    },
  },
})

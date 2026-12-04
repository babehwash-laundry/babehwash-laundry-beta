import { createFileRoute } from '@tanstack/react-router'
import { handleAuthLogin } from '@/server/auth/handlers'

export const Route = createFileRoute('/api/auth/login')({
  server: {
    handlers: {
      POST: handleAuthLogin,
    },
  },
})

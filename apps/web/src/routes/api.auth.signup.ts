import { createFileRoute } from '@tanstack/react-router'
import { handleAuthSignup } from '@/server/auth/handlers'

export const Route = createFileRoute('/api/auth/signup')({
  server: {
    handlers: {
      POST: handleAuthSignup,
    },
  },
})

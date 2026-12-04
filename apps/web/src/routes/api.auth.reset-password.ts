import { createFileRoute } from '@tanstack/react-router'
import { handleAuthResetPassword } from '@/server/auth/handlers'

export const Route = createFileRoute('/api/auth/reset-password')({
  server: {
    handlers: {
      POST: handleAuthResetPassword,
    },
  },
})

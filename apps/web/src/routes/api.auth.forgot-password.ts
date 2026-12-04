import { createFileRoute } from '@tanstack/react-router'
import { handleAuthForgotPassword } from '@/server/auth/handlers'

export const Route = createFileRoute('/api/auth/forgot-password')({
  server: {
    handlers: {
      POST: handleAuthForgotPassword,
    },
  },
})

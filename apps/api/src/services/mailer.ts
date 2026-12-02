export type MailMessage = {
  to: string | string[]
  subject: string
  html?: string
  text?: string
}

export interface Mailer {
  send(message: MailMessage): Promise<{ id?: string }>
}

export type MailerEnv = {
  RESEND_API_KEY?: string
  MAIL_FROM?: string
}

const DEFAULT_FROM = 'Starter <onboarding@resend.dev>'

export function createConsoleMailer(log: (...args: unknown[]) => void = console.log): Mailer {
  return {
    async send(message) {
      log(JSON.stringify({ event: 'mail.console', ...message }))
      return {}
    },
  }
}

export function createResendMailer(options: {
  apiKey: string
  from?: string
  fetch?: typeof fetch
}): Mailer {
  const doFetch = options.fetch ?? fetch
  const from = options.from || DEFAULT_FROM
  return {
    async send({ to, subject, html, text }) {
      const response = await doFetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${options.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ from, to: Array.isArray(to) ? to : [to], subject, html, text }),
      })
      if (!response.ok) {
        throw new Error(`Resend request failed with status ${response.status}`)
      }
      const data = (await response.json().catch(() => ({}))) as { id?: string }
      return { id: data.id }
    },
  }
}

export function createMailer(env: MailerEnv, fetchImpl?: typeof fetch): Mailer {
  const apiKey = env.RESEND_API_KEY?.trim()
  if (!apiKey) return createConsoleMailer()
  return createResendMailer({ apiKey, from: env.MAIL_FROM, fetch: fetchImpl })
}

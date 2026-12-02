import { describe, expect, it, vi } from 'vitest'
import { createConsoleMailer, createMailer } from './mailer'

describe('createMailer', () => {
  it('falls back to console adapter without API key', async () => {
    const fetchMock = vi.fn()
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    const mailer = createMailer({ RESEND_API_KEY: '  ' }, fetchMock as unknown as typeof fetch)
    await mailer.send({ to: 'a@b.co', subject: 's', text: 't' })
    expect(fetchMock).not.toHaveBeenCalled()
    expect(log).toHaveBeenCalled()
    log.mockRestore()
  })

  it('posts to Resend when API key is set', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ id: 'm1' }), { status: 200 }))
    const mailer = createMailer(
      { RESEND_API_KEY: 'k', MAIL_FROM: 'X <x@y.co>' },
      fetchMock as unknown as typeof fetch,
    )
    const result = await mailer.send({ to: 'a@b.co', subject: 's', html: '<p>h</p>' })
    expect(result.id).toBe('m1')
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://api.resend.com/emails')
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer k')
    expect(JSON.parse(init.body as string)).toMatchObject({
      from: 'X <x@y.co>',
      to: ['a@b.co'],
      subject: 's',
    })
  })

  it('throws on provider error', async () => {
    const fetchMock = vi.fn(async () => new Response('no', { status: 500 }))
    const mailer = createMailer({ RESEND_API_KEY: 'k' }, fetchMock as unknown as typeof fetch)
    await expect(mailer.send({ to: 'a@b.co', subject: 's' })).rejects.toThrow('500')
  })

  it('console mailer logs structured output', async () => {
    const log = vi.fn()
    await createConsoleMailer(log).send({ to: 'a@b.co', subject: 's' })
    expect(JSON.parse(log.mock.calls[0]?.[0] as string).event).toBe('mail.console')
  })
})

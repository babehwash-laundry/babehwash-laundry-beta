import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { ApiClientRequestError } from '@/services/http'

vi.mock('@tanstack/react-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@tanstack/react-router')>()
  return {
    ...actual,
    Link: ({
      to,
      children,
      ...rest
    }: {
      to: string
      children?: ReactNode
      [key: string]: unknown
    }) => (
      <a href={to} {...rest}>
        {children}
      </a>
    ),
  }
})

import {
  ERROR_ACTIONS,
  ERROR_FALLBACK_COPY,
  ERROR_STATUS_COPY,
  ErrorPage,
  StatusWaveBackground,
  resolveErrorStatus,
} from './error-page'

describe('resolveErrorStatus', () => {
  it('extracts status from ApiClientRequestError instances', () => {
    const error = new ApiClientRequestError({
      status: 403,
      code: 'forbidden',
      message: 'Forbidden',
    })
    expect(resolveErrorStatus(error)).toBe(403)
  })

  it('extracts status or statusCode from plain objects', () => {
    expect(resolveErrorStatus({ status: 404 })).toBe(404)
    expect(resolveErrorStatus({ statusCode: 429 })).toBe(429)
    expect(resolveErrorStatus({ status: 503, statusCode: 500 })).toBe(503)
  })

  it('falls back when status is out of range, non-integer, or missing', () => {
    expect(resolveErrorStatus({ status: 200 })).toBe(500)
    expect(resolveErrorStatus({ status: 399 })).toBe(500)
    expect(resolveErrorStatus({ status: 600 })).toBe(500)
    expect(resolveErrorStatus({ status: 404.5 })).toBe(500)
    expect(resolveErrorStatus({ status: Number.NaN })).toBe(500)
    expect(resolveErrorStatus({ status: '404' })).toBe(500)
    expect(resolveErrorStatus(new Error('Boom'))).toBe(500)
    expect(resolveErrorStatus(null)).toBe(500)
    expect(resolveErrorStatus(undefined, 503)).toBe(503)
    expect(resolveErrorStatus({ status: 204 }, 404)).toBe(404)
  })
})

describe('StatusWaveBackground', () => {
  it('renders deterministic accessible inline SVG markup across renders', () => {
    const first = renderToStaticMarkup(<StatusWaveBackground />)
    const second = renderToStaticMarkup(<StatusWaveBackground />)

    expect(first).toBe(second)
    expect(first).toContain('aria-hidden="true"')
    expect(first).toContain('focusable="false"')
    expect(first).toContain('preserveAspectRatio="xMidYMid slice"')
    expect(first).toContain('pointer-events-none')

    const pathMatches = first.match(/<path\b/g) ?? []
    expect(pathMatches).toHaveLength(34)
  })
})

describe('ErrorPage', () => {
  it.each([400, 401, 403, 404, 408, 429, 500, 502, 503, 504] as const)(
    'renders status %s with matching Indonesian copy and alert role',
    (status) => {
      const html = renderToStaticMarkup(<ErrorPage status={status} />)
      const key = String(status) as keyof typeof ERROR_STATUS_COPY

      expect(html).toContain('<main')
      expect(html).toContain('role="alert"')
      expect(html).toContain(`>${status}</p>`)
      expect(html).toContain(ERROR_STATUS_COPY[key].title)
      expect(html).toContain(ERROR_STATUS_COPY[key].message)
    },
  )

  it('uses fallback copy for unmapped status codes', () => {
    const html = renderToStaticMarkup(<ErrorPage status={599} />)
    expect(html).toContain('>599</p>')
    expect(html).toContain(ERROR_FALLBACK_COPY.title)
    expect(html).toContain(ERROR_FALLBACK_COPY.message)
    expect(html).toContain(ERROR_ACTIONS.backToHome)
  })

  it('uses sharp embedded container and rounded-tactile action controls per DESIGN.md', () => {
    const html = renderToStaticMarkup(<ErrorPage status={403} embedded />)
    expect(html).toContain('<section')
    expect(html).not.toContain('<main')
    expect(html).toContain('rounded-none border border-border')
    expect(html).toContain('rounded-tactile')
    expect(html).not.toContain('rounded-full')
    expect(html).not.toContain('rounded-3xl')
    expect(html).not.toContain('rounded-2xl')
    expect(html).toContain(ERROR_ACTIONS.backToDashboard)
  })

  it('renders back-to-login primary and back-to-home secondary actions for 401', () => {
    const html = renderToStaticMarkup(<ErrorPage status={401} />)
    expect(html).toContain('href="/login"')
    expect(html).toContain('href="/"')
    expect(html).toContain(ERROR_ACTIONS.backToLogin)
    expect(html).toContain(ERROR_ACTIONS.backToHome)
  })

  it('renders reload action automatically for transient statuses', () => {
    const html = renderToStaticMarkup(<ErrorPage status={503} />)
    expect(html).toContain(ERROR_ACTIONS.backToHome)
    expect(html).toContain(ERROR_ACTIONS.reloadPage)
  })

  it('supports custom title, message, actions, and slots without injecting redundant reload buttons', () => {
    const html = renderToStaticMarkup(
      <ErrorPage
        status={500}
        title="Judul khusus"
        message={'Baris satu\nBaris dua'}
        primaryAction={{ label: 'Coba sekarang', onClick: () => undefined }}
        secondaryAction={{ label: 'Halaman status', href: 'https://status.example.com' }}
      />,
    )
    expect(html).toContain('Judul khusus')
    expect(html).toContain('Baris satu\nBaris dua')
    expect(html).toContain('Coba sekarang')
    expect(html).toContain('href="https://status.example.com"')
    expect(html).toContain('Halaman status')

    const customPrimaryOnly = renderToStaticMarkup(
      <ErrorPage status={500} primaryAction={{ label: 'Coba lagi', onClick: () => undefined }} />,
    )
    expect(customPrimaryOnly).toContain('Coba lagi')
    expect(customPrimaryOnly).not.toContain(ERROR_ACTIONS.reloadPage)

    const withSlots = renderToStaticMarkup(
      <ErrorPage
        status={404}
        primarySlot={<span data-testid="custom-primary">Slot primer</span>}
        secondarySlot={<span data-testid="custom-secondary">Slot sekunder</span>}
      />,
    )
    expect(withSlots).toContain('data-testid="custom-primary"')
    expect(withSlots).toContain('data-testid="custom-secondary"')
  })

  it('allows suppressing actions explicitly with null', () => {
    const html = renderToStaticMarkup(
      <ErrorPage status={404} primaryAction={null} secondaryAction={null} />,
    )
    expect(html).not.toContain(ERROR_ACTIONS.backToHome)
    expect(html).not.toContain('<button')
    expect(html).not.toContain('<a ')
  })

  it('renders dev detail inside a collapsible pre block when provided', () => {
    const html = renderToStaticMarkup(
      <ErrorPage status={500} detail="TypeError: Cannot read properties of null" />,
    )
    expect(html).toContain('<details')
    expect(html).toContain('<summary')
    expect(html).toContain(ERROR_ACTIONS.technicalDetails)
    expect(html).toContain('<pre')
    expect(html).toContain('TypeError: Cannot read properties of null')
    expect(html).toContain('rounded-tactile')
    expect(html).not.toContain('scroll-fade-y')
  })

  it('omits the detail block when detail is empty or whitespace', () => {
    const html = renderToStaticMarkup(<ErrorPage status={500} detail="   " />)
    expect(html).not.toContain('<details')
    expect(html).not.toContain('<pre')
  })
})

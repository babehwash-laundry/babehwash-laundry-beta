import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it } from 'vitest'
import { TOAST_DURATION_MS, dismissToast, toast, toastManager } from '@/stores/toast'
import {
  Toast,
  ToastAction,
  ToastClose,
  ToastContent,
  ToastDescription,
  ToastIcon,
  ToastProvider,
  ToastTitle,
  ToastViewport,
  Toaster,
  createToastManager,
  getToastSurfaceClass,
} from './toast'

describe('toast store', () => {
  beforeEach(() => {
    toastManager.close()
  })

  it('exposes backward-compatible semantic helpers and loading state', () => {
    const idSuccess = toast.success('Berhasil')
    const idError = toast.error('Gagal', 3000)
    const idWarning = toast.warning('Perhatian', { description: 'Cek ulang data' })
    const idInfo = toast.info('Info')
    const idLoading = toast.loading('Menyimpan...')

    expect(idSuccess).toBeTruthy()
    expect(idError).toBeTruthy()
    expect(idWarning).toBeTruthy()
    expect(idInfo).toBeTruthy()
    expect(idLoading).toBeTruthy()
    expect(TOAST_DURATION_MS).toBe(5000)
    expect(() => dismissToast(idError)).not.toThrow()
    expect(() => toast.dismiss(idLoading)).not.toThrow()
  })
})

describe('getToastSurfaceClass', () => {
  it('matches garasi.571 light gradients and includes dark mode surfaces for every state', () => {
    const success = getToastSurfaceClass('success')
    expect(success).toContain('#ECF9F2')
    expect(success).toContain('#DCE7E1')
    expect(success).toContain('dark:')

    const info = getToastSurfaceClass('info')
    expect(info).toContain('#EEF4FF')
    expect(info).toContain('#DCE3EE')
    expect(info).toContain('dark:')

    const loading = getToastSurfaceClass('loading')
    expect(loading).toBe(info)

    const warning = getToastSurfaceClass('warning')
    expect(warning).toContain('#FFF8EB')
    expect(warning).toContain('#EAE2D0')
    expect(warning).toContain('dark:')

    const error = getToastSurfaceClass('error')
    expect(error).toContain('#FEF1F1')
    expect(error).toContain('#ECDCDC')
    expect(error).toContain('dark:')

    const fallback = getToastSurfaceClass(undefined)
    expect(fallback).toContain('bg-white')
    expect(fallback).toContain('#E4E1DC')
    expect(fallback).toContain('dark:')
  })
})

describe('ToastIcon', () => {
  it('renders semantic circular icon badges for all supported types', () => {
    expect(renderToStaticMarkup(<ToastIcon type="success" />)).toContain('bg-[#249F6B]')
    const infoHtml = renderToStaticMarkup(<ToastIcon type="info" />)
    expect(infoHtml).toContain('bg-[#3B6AF5]')
    expect(infoHtml).toContain('>i<')
    expect(renderToStaticMarkup(<ToastIcon type="warning" />)).toContain('bg-[#D97706]')
    expect(renderToStaticMarkup(<ToastIcon type="error" />)).toContain('bg-[#DC4C46]')
    const loadingHtml = renderToStaticMarkup(<ToastIcon type="loading" />)
    expect(loadingHtml).toContain('bg-[#3B6AF5]')
    expect(loadingHtml).toContain('animate-spin')
    expect(renderToStaticMarkup(<ToastIcon type={undefined} />)).toBe('')
  })
})

describe('Toaster', () => {
  it('renders children during SSR without crashing', () => {
    const manager = createToastManager()
    const html = renderToStaticMarkup(
      <Toaster toastManager={manager}>
        <main>Konten</main>
      </Toaster>,
    )
    expect(html).toContain('Konten')
  })

  it('renders toast card structure with title, description, action, and close label', () => {
    const manager = createToastManager()
    const sampleToast = {
      id: 'toast-sample',
      type: 'success',
      title: 'Perubahan tersimpan',
      description: 'Data pelanggan berhasil diperbarui.',
      actionProps: { children: 'Lihat' },
    }
    const html = renderToStaticMarkup(
      <ToastProvider toastManager={manager}>
        <ToastViewport>
          <Toast toast={sampleToast}>
            <ToastContent>
              <ToastIcon type={sampleToast.type} />
              <ToastTitle />
              <ToastDescription />
              <ToastAction />
              <ToastClose />
            </ToastContent>
          </Toast>
        </ToastViewport>
      </ToastProvider>,
    )
    expect(html).toContain('Perubahan tersimpan')
    expect(html).toContain('Data pelanggan berhasil diperbarui.')
    expect(html).toContain('Lihat')
    expect(html).toContain('aria-label="Tutup notifikasi"')
    expect(html).toContain('rounded-[14px]')
  })
})

import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it } from 'vitest'
import { dismissToast, toast, toastStore } from '@/stores/toast'
import { ToastList, Toaster } from './toast'

describe('toast store', () => {
  beforeEach(() => {
    toastStore.items.set([])
  })

  it('queues semantic variants and dismisses by id', () => {
    toast.success('a')
    const id = toast.error('b')
    toast.warning('c')
    toast.info('d')
    expect(toastStore.items.get().map((t) => t.variant)).toEqual([
      'success',
      'destructive',
      'warning',
      'info',
    ])
    dismissToast(id)
    expect(toastStore.items.get()).toHaveLength(3)
  })
})

describe('Toaster', () => {
  it('renders aria-live region with close button', () => {
    const html = renderToStaticMarkup(
      <ToastList
        items={[{ id: '1', variant: 'success', message: 'Tersimpan' }]}
        onDismiss={() => {}}
      />,
    )
    expect(html).toContain('aria-live="polite"')
    expect(html).toContain('Tersimpan')
    expect(html).toContain('aria-label="Tutup notifikasi"')
  })

  it('renders empty live region without items', () => {
    toastStore.items.set([])
    expect(renderToStaticMarkup(<Toaster />)).toContain('aria-live="polite"')
  })
})

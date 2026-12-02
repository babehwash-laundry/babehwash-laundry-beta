import { observable } from '@legendapp/state'

export type ToastVariant = 'success' | 'destructive' | 'warning' | 'info'

export interface ToastItem {
  id: string
  variant: ToastVariant
  message: string
}

export const TOAST_DURATION_MS = 5000

export const toastStore = observable<{ items: ToastItem[] }>({ items: [] })

let counter = 0

export function dismissToast(id: string): void {
  toastStore.items.set((items) => items.filter((item) => item.id !== id))
}

function push(variant: ToastVariant, message: string, duration = TOAST_DURATION_MS): string {
  counter += 1
  const id = `toast-${counter}`
  toastStore.items.set((items) => [...items, { id, variant, message }])
  if (typeof window !== 'undefined' && duration > 0) {
    window.setTimeout(() => dismissToast(id), duration)
  }
  return id
}

export const toast = {
  success: (message: string, duration?: number) => push('success', message, duration),
  error: (message: string, duration?: number) => push('destructive', message, duration),
  warning: (message: string, duration?: number) => push('warning', message, duration),
  info: (message: string, duration?: number) => push('info', message, duration),
}

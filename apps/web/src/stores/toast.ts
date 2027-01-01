import {
  Toast as ToastPrimitive,
  type ToastManagerAddOptions,
  type ToastManagerPromiseOptions,
  type ToastManagerUpdateOptions,
  type ToastObject,
} from '@base-ui/react/toast'
import type { ReactNode } from 'react'

export type ToastType = 'success' | 'error' | 'warning' | 'info' | 'loading' | 'default'

export type ToastOptions = Omit<
  ToastManagerAddOptions<Record<string, unknown>>,
  'title' | 'type' | 'description'
> & {
  description?: ReactNode
  duration?: number
}

export type ToastInput = number | ToastOptions

export const TOAST_DURATION_MS = 5000

export const toastManager = ToastPrimitive.createToastManager()

function buildAddOptions(
  type: ToastType,
  title: string,
  optionsOrDuration?: ToastInput,
): ToastManagerAddOptions<Record<string, unknown>> {
  const defaultTimeout = type === 'loading' ? 0 : TOAST_DURATION_MS

  if (typeof optionsOrDuration === 'number') {
    return {
      type: type === 'default' ? undefined : type,
      title,
      timeout: optionsOrDuration,
    }
  }

  const { duration, timeout, ...rest } = optionsOrDuration ?? {}

  return {
    ...rest,
    type: type === 'default' ? undefined : type,
    title,
    timeout: timeout ?? duration ?? defaultTimeout,
  }
}

export function dismissToast(id: string): void {
  toastManager.close(id)
}

export const toast = {
  add: <Data extends object = Record<string, unknown>>(options: ToastManagerAddOptions<Data>) =>
    toastManager.add(options),
  update: <Data extends object = Record<string, unknown>>(
    id: string,
    updates:
      | ToastManagerUpdateOptions<Data>
      | ((prevToast: ToastObject<Data>) => ToastManagerUpdateOptions<Data>),
  ) => toastManager.update(id, updates),
  promise: <Value, Data extends object = Record<string, unknown>>(
    promise: Promise<Value>,
    options: ToastManagerPromiseOptions<Value, Data>,
  ) => toastManager.promise(promise, options),
  close: (id?: string) => toastManager.close(id),
  dismiss: (id?: string) => toastManager.close(id),
  success: (message: string, optionsOrDuration?: ToastInput) =>
    toastManager.add(buildAddOptions('success', message, optionsOrDuration)),
  error: (message: string, optionsOrDuration?: ToastInput) =>
    toastManager.add(buildAddOptions('error', message, optionsOrDuration)),
  warning: (message: string, optionsOrDuration?: ToastInput) =>
    toastManager.add(buildAddOptions('warning', message, optionsOrDuration)),
  info: (message: string, optionsOrDuration?: ToastInput) =>
    toastManager.add(buildAddOptions('info', message, optionsOrDuration)),
  loading: (message: string, optionsOrDuration?: ToastInput) =>
    toastManager.add(buildAddOptions('loading', message, optionsOrDuration)),
}

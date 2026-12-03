import type { DeliveryTaskDTO } from '@babehwash-laundry-beta/shared/contracts'
import {
  CheckCircle2Icon,
  MapPinnedIcon,
  MessageCircleIcon,
  NavigationIcon,
  PhoneIcon,
  PlayIcon,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { TruncatedText } from '@/components/ui/tooltip'
import { formatCurrency } from '@/lib/format'
import { cn } from '@/lib/utils'

export type DeliveryTaskCardProps = {
  task: DeliveryTaskDTO
  starting?: boolean
  onStart: (task: DeliveryTaskDTO) => void
  onComplete: (task: DeliveryTaskDTO) => void
  className?: string
}

function normalizeWhatsappDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '')
  if (!digits) return ''
  if (digits.startsWith('62')) return digits
  if (digits.startsWith('0')) return `62${digits.slice(1)}`
  return digits
}

function paymentLabel(task: DeliveryTaskDTO): {
  text: string
  variant: 'income' | 'due' | 'muted'
} {
  const cod = task.codAmount ?? 0
  if (cod <= 0) return { text: 'Lunas', variant: 'income' }
  return { text: `Tagih COD ${formatCurrency(cod)}`, variant: 'due' }
}

function statusLabel(status: DeliveryTaskDTO['status']): string {
  switch (status) {
    case 'assigned':
      return 'Menunggu'
    case 'in_progress':
      return 'Dalam perjalanan'
    case 'completed':
      return 'Selesai'
    case 'cancelled':
      return 'Dibatalkan'
    default:
      return status
  }
}

function taskTypeLabel(taskType: DeliveryTaskDTO['taskType']): string {
  return taskType === 'pickup' ? 'Jemput' : 'Antar'
}

/** One-handed courier task card with call/WA/maps shortcuts and status actions. */
export function DeliveryTaskCard({
  task,
  starting = false,
  onStart,
  onComplete,
  className,
}: DeliveryTaskCardProps) {
  const payment = paymentLabel(task)
  const whatsappDigits = normalizeWhatsappDigits(task.customerWhatsapp)
  const phoneHref = whatsappDigits ? `tel:+${whatsappDigits}` : undefined
  const waHref = whatsappDigits ? `https://wa.me/${whatsappDigits}` : undefined
  const mapsHref = task.address?.trim()
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(task.address.trim())}`
    : undefined
  const isCompleted = task.status === 'completed' || task.status === 'cancelled'
  const canStart = task.status === 'assigned'
  const canComplete = task.status === 'assigned' || task.status === 'in_progress'

  return (
    <Card
      className={cn(
        'flex flex-col gap-3 p-4 shadow-xs transition-[transform,border-color] duration-150 active:scale-[0.99]',
        task.status === 'in_progress' && 'border-sky-500/40 bg-sky-50/70 dark:bg-sky-950/20',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={task.taskType === 'pickup' ? 'capital' : 'due'}>
              {taskTypeLabel(task.taskType)}
            </Badge>
            <Badge variant={task.status === 'in_progress' ? 'due' : 'muted'}>
              {statusLabel(task.status)}
            </Badge>
          </div>
          <p className="font-display text-base leading-6 font-semibold tracking-tight text-foreground">
            {task.customerName}
          </p>
          <p className="font-mono text-sm text-muted-foreground">{task.orderNumber}</p>
        </div>
        <Badge variant={payment.variant}>{payment.text}</Badge>
      </div>

      {task.address?.trim() ? (
        <div className="flex items-start gap-2 text-sm text-foreground">
          <MapPinnedIcon
            className="mt-0.5 size-4 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
          <TruncatedText lines={2} className="min-w-0 flex-1 text-sm leading-5">
            {task.address.trim()}
          </TruncatedText>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Alamat belum diisi.</p>
      )}

      <div className="grid grid-cols-3 gap-2">
        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          disabled={!phoneHref}
          asChild={Boolean(phoneHref)}
        >
          {phoneHref ? (
            <a href={phoneHref} aria-label={`Telepon ${task.customerName}`}>
              <PhoneIcon className="size-4" aria-hidden="true" />
              Telepon
            </a>
          ) : (
            <>
              <PhoneIcon className="size-4" aria-hidden="true" />
              Telepon
            </>
          )}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          disabled={!waHref}
          asChild={Boolean(waHref)}
        >
          {waHref ? (
            <a
              href={waHref}
              target="_blank"
              rel="noreferrer"
              aria-label={`WhatsApp ${task.customerName}`}
            >
              <MessageCircleIcon className="size-4" aria-hidden="true" />
              WA
            </a>
          ) : (
            <>
              <MessageCircleIcon className="size-4" aria-hidden="true" />
              WA
            </>
          )}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          disabled={!mapsHref}
          asChild={Boolean(mapsHref)}
        >
          {mapsHref ? (
            <a href={mapsHref} target="_blank" rel="noreferrer" aria-label="Buka peta">
              <NavigationIcon className="size-4" aria-hidden="true" />
              Peta
            </a>
          ) : (
            <>
              <NavigationIcon className="size-4" aria-hidden="true" />
              Peta
            </>
          )}
        </Button>
      </div>

      {!isCompleted ? (
        <div className="flex flex-col gap-2 sm:flex-row">
          {canStart ? (
            <Button
              type="button"
              variant="secondary"
              className="min-h-11 flex-1"
              loading={starting}
              onClick={() => onStart(task)}
            >
              <PlayIcon className="size-4" aria-hidden="true" />
              Mulai Jalan
            </Button>
          ) : null}
          {canComplete ? (
            <Button type="button" className="min-h-11 flex-1" onClick={() => onComplete(task)}>
              <CheckCircle2Icon className="size-4" aria-hidden="true" />
              Selesai
            </Button>
          ) : null}
        </div>
      ) : null}
    </Card>
  )
}

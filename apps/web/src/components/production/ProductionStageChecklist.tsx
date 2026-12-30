import type {
  ProductionStageDTO,
  ProductionStageLogDTO,
} from '@babehwash-laundry-beta/shared/contracts'
import { CheckIcon, CircleIcon } from 'lucide-react'
import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'
import { formatProductionTimestamp, PRODUCTION_STAGE_LABEL } from './labels'

export type ProductionStageChecklistProps = {
  orderId: string
  requiredStages: readonly ProductionStageDTO[]
  completedStages: readonly ProductionStageDTO[]
  stageLogs: readonly ProductionStageLogDTO[]
  rackCode: string | null
  disabled?: boolean
  completingStage?: ProductionStageDTO | null
  onCompleteStage: (input: { stage: ProductionStageDTO; rackCode?: string }) => void
  className?: string
}

function stageMeta(done: boolean, isNext: boolean, log: ProductionStageLogDTO | undefined): string {
  if (done) {
    return [
      log?.completedByName?.trim() || 'Pegawai',
      log?.completedAt ? formatProductionTimestamp(log.completedAt) : null,
    ]
      .filter(Boolean)
      .join(' · ')
  }
  return isNext ? 'Tahap berikutnya' : 'Menunggu'
}

function StageChecklistItem({
  stage,
  index,
  done,
  isNext,
  log,
  rackCode,
}: {
  stage: ProductionStageDTO
  index: number
  done: boolean
  isNext: boolean
  log: ProductionStageLogDTO | undefined
  rackCode: string | null
}) {
  const meta = stageMeta(done, isNext, log)

  return (
    <li
      className={cn(
        'flex min-h-14 items-start gap-3 rounded-2xl border border-border/80 bg-card px-3.5 py-3',
        isNext && 'border-primary/40 bg-accent/40',
        done && 'bg-muted/40',
      )}
    >
      <span
        className={cn(
          'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full',
          done
            ? 'bg-income-soft text-income'
            : isNext
              ? 'bg-primary text-primary-foreground'
              : 'bg-muted text-muted-foreground',
        )}
        aria-hidden="true"
      >
        {done ? (
          <CheckIcon className="size-4" />
        ) : (
          <CircleIcon className={cn('size-3.5', isNext ? 'fill-current' : '')} />
        )}
      </span>
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="text-sm font-medium text-foreground">
          <span className="mr-2 text-muted-foreground tabular-nums">{index + 1}.</span>
          {PRODUCTION_STAGE_LABEL[stage]}
        </p>
        <p className="text-sm text-muted-foreground">{meta}</p>
        {done && stage === 'rak_penyimpanan' && (log?.rackCode || rackCode) ? (
          <p className="text-sm text-muted-foreground">Rak {log?.rackCode ?? rackCode}</p>
        ) : null}
      </div>
    </li>
  )
}

/** Dynamic workflow checklist with employee + timestamp meta and rack input. */
export function ProductionStageChecklist({
  orderId,
  requiredStages,
  completedStages,
  stageLogs,
  rackCode,
  disabled,
  completingStage,
  onCompleteStage,
  className,
}: ProductionStageChecklistProps) {
  const rackInputId = useId()
  const completedSet = new Set(completedStages)
  const remainingStages = requiredStages.filter((stage) => !completedSet.has(stage))
  const nextStage = remainingStages[0] ?? null
  const logByStage = new Map(stageLogs.map((log) => [log.stage, log] as const))

  const [rackDraft, setRackDraft] = useState({ orderId, value: rackCode ?? '' })
  const draftRackCode = rackDraft.orderId === orderId ? rackDraft.value : (rackCode ?? '')
  const needsRack = nextStage === 'rak_penyimpanan'
  const rackValue = draftRackCode.trim()
  const canCompleteNext =
    Boolean(nextStage) &&
    !disabled &&
    completingStage == null &&
    (!needsRack || rackValue.length > 0)

  function completeNext() {
    if (!nextStage || !canCompleteNext) return
    onCompleteStage({
      stage: nextStage,
      rackCode: needsRack ? rackValue : undefined,
    })
  }

  if (requiredStages.length === 0) {
    return (
      <p className={cn('text-sm text-muted-foreground', className)}>
        Layanan order ini belum punya tahapan produksi.
      </p>
    )
  }

  return (
    <div className={cn('space-y-4', className)}>
      <ol className="space-y-2">
        {requiredStages.map((stage, index) => (
          <StageChecklistItem
            key={stage}
            stage={stage}
            index={index}
            done={completedSet.has(stage)}
            isNext={stage === nextStage}
            log={logByStage.get(stage)}
            rackCode={rackCode}
          />
        ))}
      </ol>

      {nextStage ? (
        <div className="space-y-3 rounded-2xl border border-border bg-card p-4 shadow-xs">
          {needsRack ? (
            <div className="space-y-2">
              <Label htmlFor={rackInputId}>Kode rak penyimpanan</Label>
              <Input
                id={rackInputId}
                value={draftRackCode}
                placeholder="Contoh: RACK-A3"
                autoComplete="off"
                disabled={disabled || completingStage != null}
                className="h-12 text-base"
                onChange={(event) => setRackDraft({ orderId, value: event.target.value })}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    completeNext()
                  }
                }}
              />
            </div>
          ) : null}

          <Button
            type="button"
            size="lg"
            className="min-h-12 w-full"
            disabled={!canCompleteNext}
            loading={completingStage === nextStage}
            onClick={completeNext}
          >
            Selesai: {PRODUCTION_STAGE_LABEL[nextStage]}
          </Button>
        </div>
      ) : (
        <p className="rounded-2xl border border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
          Semua tahapan produksi sudah selesai
          {rackCode ? ` · rak ${rackCode}` : ''}.
        </p>
      )}
    </div>
  )
}

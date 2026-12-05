import {
  PRODUCTION_STAGE_LIST,
  type ProductionStageDTO,
} from '@babehwash-laundry-beta/shared/contracts'
import { PRODUCTION_STAGE_LABEL } from '@/components/master/labels'
import { cn } from '@/lib/utils'

export type WorkflowStepsEditorProps = {
  value: readonly ProductionStageDTO[]
  onChange: (next: ProductionStageDTO[]) => void
  disabled?: boolean
  error?: string
}

/** Ordered multi-select for laundry production workflow stages. */
export function WorkflowStepsEditor({
  value,
  onChange,
  disabled = false,
  error,
}: WorkflowStepsEditorProps) {
  const selected = new Set(value)

  function toggleStage(stage: ProductionStageDTO) {
    if (disabled) return
    if (selected.has(stage)) {
      onChange(value.filter((entry) => entry !== stage))
      return
    }
    const next = PRODUCTION_STAGE_LIST.filter((entry) => selected.has(entry) || entry === stage)
    onChange(next)
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {PRODUCTION_STAGE_LIST.map((stage) => {
          const isSelected = selected.has(stage)
          return (
            <button
              key={stage}
              type="button"
              disabled={disabled}
              aria-pressed={isSelected}
              className={cn(
                'inline-flex h-9 cursor-pointer items-center rounded-full px-3 text-sm transition-[color,background-color,transform] duration-150 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60',
                isSelected
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted/70 text-muted-foreground ring-1 ring-foreground/8 hover:text-foreground',
              )}
              onClick={() => toggleStage(stage)}
            >
              {PRODUCTION_STAGE_LABEL[stage]}
            </button>
          )
        })}
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {value.length > 0 ? (
        <p className="text-sm text-muted-foreground">
          Urutan: {value.map((stage) => PRODUCTION_STAGE_LABEL[stage]).join(' → ')}
        </p>
      ) : null}
    </div>
  )
}

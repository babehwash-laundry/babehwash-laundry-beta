import {
  BarChart,
  LineChart,
  PieChart,
  type BarSeriesOption,
  type LineSeriesOption,
  type PieSeriesOption,
} from 'echarts/charts'
import {
  GridComponent,
  TooltipComponent,
  type GridComponentOption,
  type TooltipComponentOption,
} from 'echarts/components'
import {
  init as initECharts,
  use as registerEChartsModules,
  type ComposeOption,
  type ECharts,
} from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { useEffect, useRef } from 'react'
import { cn } from '@/lib/utils'

registerEChartsModules([
  BarChart,
  LineChart,
  PieChart,
  GridComponent,
  TooltipComponent,
  CanvasRenderer,
])

export type DashboardChartOption = ComposeOption<
  | BarSeriesOption
  | LineSeriesOption
  | PieSeriesOption
  | GridComponentOption
  | TooltipComponentOption
>

type EChartsCanvasProps = {
  option: DashboardChartOption
  ariaLabel: string
  className?: string
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function EChartsCanvas({ option, ariaLabel, className }: EChartsCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const chartRef = useRef<ECharts | null>(null)

  useEffect(() => {
    const el = containerRef.current
    if (!el || typeof window === 'undefined') return

    const instance = initECharts(el, undefined, { renderer: 'canvas' })
    chartRef.current = instance

    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            instance.resize()
          })
        : null

    observer?.observe(el)

    return () => {
      observer?.disconnect()
      instance.dispose()
      chartRef.current = null
    }
  }, [])

  useEffect(() => {
    const instance = chartRef.current
    if (!instance) return
    const reduced = prefersReducedMotion()
    instance.setOption(
      {
        ...option,
        animation: !reduced,
        animationDuration: reduced ? 0 : 450,
      },
      { notMerge: true },
    )
  }, [option])

  return (
    <div ref={containerRef} role="img" aria-label={ariaLabel} className={cn('w-full', className)} />
  )
}

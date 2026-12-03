import { useMemo, type SVGAttributes } from 'react'
import { cn } from '@/lib/utils'
import { buildQrMatrix } from './qr-matrix'

export type QrCodeSvgProps = Omit<SVGAttributes<SVGSVGElement>, 'children'> & {
  /** Deterministic payload, typically `qr_code_payload` / order number. */
  payload: string
  /** Rendered box size in CSS pixels. */
  size?: number
  title?: string
}

/** Deterministic QR SVG from a laundry order `qr_code_payload`. */
export function QrCodeSvg({
  payload,
  size = 160,
  title = 'Kode QR order',
  className,
  ...props
}: QrCodeSvgProps) {
  const matrix = useMemo(() => {
    try {
      return buildQrMatrix(payload)
    } catch {
      return null
    }
  }, [payload])

  if (!matrix || matrix.length === 0) {
    return (
      <div
        className={cn(
          'flex items-center justify-center rounded-xl bg-muted text-center text-sm text-muted-foreground',
          className,
        )}
        style={{ width: size, height: size }}
        role="img"
        aria-label="QR tidak tersedia"
      >
        QR tidak tersedia
      </div>
    )
  }

  const modules = matrix.length
  const paths: string[] = []
  for (let row = 0; row < modules; row += 1) {
    for (let col = 0; col < modules; col += 1) {
      if (!matrix[row]![col]) continue
      paths.push(`M${col} ${row}h1v1h-1z`)
    }
  }

  return (
    <svg
      role="img"
      aria-label={title}
      viewBox={`0 0 ${modules} ${modules}`}
      width={size}
      height={size}
      className={cn('rounded-md bg-white text-black', className)}
      shapeRendering="crispEdges"
      {...props}
    >
      <title>{title}</title>
      <rect width={modules} height={modules} fill="white" />
      <path d={paths.join('')} fill="currentColor" />
    </svg>
  )
}

import type { ReactNode } from 'react'

export function PageHeader({
  title,
  description,
  children,
}: {
  title: string
  description?: string
  children?: ReactNode
}) {
  const descriptionElement = description ? (
    <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted-foreground">{description}</p>
  ) : null

  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h1 className="font-display text-2xl leading-tight font-extrabold tracking-[-0.03em] text-foreground sm:text-3xl">
          {title}
        </h1>
        {descriptionElement}
      </div>
      {children}
    </div>
  )
}

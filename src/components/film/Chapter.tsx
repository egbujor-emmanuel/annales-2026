import type { ReactNode } from 'react'

interface ChapterProps {
  id: string
  /** A sentence from the visitor's own numbers, set like the other acts of the film. */
  title: ReactNode
  children: ReactNode
  className?: string
}

/** One act of the film: a sentence heading and its content, left-aligned on the 12-column grid. */
export function Chapter({ id, title, children, className = '' }: ChapterProps) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className={`mx-auto max-w-[1280px] px-4 py-16 sm:px-8 md:py-24 ${className}`}>
      <h2 id={`${id}-h`} className="act-line">
        {title}
      </h2>
      {children}
    </section>
  )
}

/** A figure with its unit on the same baseline: "412 deploys", never a big number under a tiny label. */
export function Figure({ value, unit, tone = 'ink' }: { value: string; unit: string; tone?: 'ink' | 'sil' }) {
  return (
    <p className="flex items-baseline gap-3">
      <span className={`t-num ${tone === 'sil' ? 'text-sil' : ''}`}>{value}</span>
      <span className="text-body text-cinis">{unit}</span>
    </p>
  )
}

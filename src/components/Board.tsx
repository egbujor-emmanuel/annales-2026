import { useEffect, useRef } from 'react'
import { dayMonth, cleanTitle } from '../lib/chronicle'
import type { Coat } from '../lib/timeline'
import { COAT_FADE_S, GHOSTS, gsap, useGSAP, useReducedMotion } from '../motion'

interface BoardProps {
  coats: readonly Coat[]
  index: number
  offsetMinutes: number
  className?: string
  /** Frames with no known date (public records): describe them by position, never by an invented date. */
  undated?: boolean
}

const PRELOAD_AHEAD = 3

/**
 * The tabula: the coat on show at full opacity with up to four older coats ghosting through,
 * the way earlier writing shows through fresh whitewash. Opacity only; whitewash doesn't move.
 */
export function Board({ coats, index, offsetMinutes, className = '', undated = false }: BoardProps) {
  const root = useRef<HTMLDivElement>(null)
  const lastTop = useRef<string | null>(null)
  const reduced = useReducedMotion()
  const start = Math.max(0, index - (GHOSTS.length - 1))
  const visible = coats.slice(start, index + 1)

  // Warm the next few screenshots so a new coat never lands as a blank.
  useEffect(() => {
    for (const c of coats.slice(index + 1, index + 1 + PRELOAD_AHEAD)) {
      const img = new Image()
      img.crossOrigin = 'anonymous'
      img.src = c.screenshot
    }
  }, [coats, index])

  useGSAP(
    () => {
      const imgs = root.current?.querySelectorAll<HTMLImageElement>('img[data-depth]') ?? []
      const top = coats[index]?.id ?? null
      imgs.forEach((img) => {
        const depth = Number(img.dataset.depth)
        const target = GHOSTS[depth] ?? 0
        if (reduced) {
          gsap.set(img, { opacity: target })
        } else if (depth === 0 && img.dataset.id !== lastTop.current) {
          gsap.fromTo(img, { opacity: 0 }, { opacity: 1, duration: COAT_FADE_S, ease: 'power2.out', overwrite: true })
        } else {
          gsap.to(img, { opacity: target, duration: COAT_FADE_S, ease: 'power2.out', overwrite: true })
        }
      })
      lastTop.current = top
    },
    { scope: root, dependencies: [index, coats, reduced] },
  )

  if (coats.length === 0) {
    return <div className={`board ${className}`} role="img" aria-label="No screenshots yet" />
  }

  return (
    <div ref={root} className={`board ${className}`}>
      {visible.map((coat, i) => {
        const depth = visible.length - 1 - i
        const title = cleanTitle(coat.title)
        return (
          <img
            key={coat.id}
            data-id={coat.id}
            data-depth={depth}
            src={coat.screenshot}
            alt={depth === 0 ? (undated ? `Frame ${start + i + 1} of ${coats.length}` : `The site on ${dayMonth(coat.createdAt, offsetMinutes)}${title ? `, after “${title}”` : ''}`) : ''}
            aria-hidden={depth === 0 ? undefined : true}
            width={960}
            height={600}
            decoding="async"
            fetchPriority={depth === 0 ? 'high' : 'low'}
            crossOrigin="anonymous"
            onError={(e) => {
              // A screenshot that won't load shows bare plaster, not a broken-image icon.
              e.currentTarget.style.visibility = 'hidden'
            }}
            style={{ opacity: GHOSTS[depth], zIndex: GHOSTS.length - depth }}
          />
        )
      })}
    </div>
  )
}

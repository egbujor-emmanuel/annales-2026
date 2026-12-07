import { useCallback, useMemo, useRef, type KeyboardEvent, type PointerEvent } from 'react'
import { entryFor, shortMonth } from '../lib/chronicle'
import { axisLabels, fractionIn, rulerDomain, type Coat } from '../lib/timeline'

export interface Tick {
  id: string
  createdAt: string
  failed: boolean
}

interface RulerProps {
  year: number
  ticks: readonly Tick[]
  coats: readonly Coat[]
  index: number
  offsetMinutes: number
  onSeek: (index: number) => void
  label: string
}

/** One tick per deploy across the year (ochre when it failed); the blue mark is the coat on show. */
export function Ruler({ year, ticks, coats, index, offsetMinutes, onSeek, label }: RulerProps) {
  const track = useRef<HTMLDivElement>(null)
  const current = coats[index]
  const domain = useMemo(() => rulerDomain(ticks.map((t) => t.createdAt), year), [ticks, year])
  const labels = useMemo(() => axisLabels(domain, shortMonth), [domain])

  const seekToX = useCallback(
    (clientX: number) => {
      const rect = track.current?.getBoundingClientRect()
      if (!rect || coats.length === 0) return
      const f = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width))
      let best = 0
      let bestDist = Infinity
      coats.forEach((c, i) => {
        const dist = Math.abs(fractionIn(c.createdAt, domain) - f)
        if (dist < bestDist) {
          best = i
          bestDist = dist
        }
      })
      onSeek(best)
    },
    [coats, onSeek, domain],
  )

  const onKey = (e: KeyboardEvent<HTMLDivElement>): void => {
    const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[e.key]
    if (e.key === 'Home') onSeek(0)
    else if (e.key === 'End') onSeek(coats.length - 1)
    else if (step) onSeek(Math.min(coats.length - 1, Math.max(0, index + step)))
    else return
    e.preventDefault()
  }

  const onPointer = (e: PointerEvent<HTMLDivElement>): void => {
    if (e.type === 'pointerdown') e.currentTarget.setPointerCapture(e.pointerId)
    if (e.type === 'pointerdown' || e.buttons === 1) seekToX(e.clientX)
  }

  return (
    <div className="mt-6 select-none">
      <div
        ref={track}
        role="slider"
        tabIndex={coats.length > 0 ? 0 : -1}
        aria-label={label}
        aria-valuemin={coats.length > 0 ? 1 : 0}
        aria-valuemax={coats.length}
        aria-valuenow={coats.length > 0 ? index + 1 : 0}
        aria-valuetext={current ? entryFor(current, offsetMinutes) : 'No deploys'}
        onKeyDown={onKey}
        onPointerDown={onPointer}
        onPointerMove={onPointer}
        className="relative h-9 cursor-pointer touch-none rounded-[2px] bg-calx-old"
      >
        {ticks.map((t) => (
          <span
            key={t.id}
            aria-hidden
            className={`absolute bottom-2 w-px ${t.failed ? 'h-5 bg-sil' : 'h-3.5 bg-ink'}`}
            style={{ left: `${fractionIn(t.createdAt, domain) * 100}%` }}
          />
        ))}
        {current && (
          <span
            aria-hidden
            className="absolute -bottom-2 h-0 w-0 -translate-x-1/2 border-x-[7px] border-b-[8px] border-x-transparent border-b-caeruleum"
            style={{ left: `${fractionIn(current.createdAt, domain) * 100}%` }}
          />
        )}
      </div>
      <div aria-hidden className="relative mt-3 h-5 text-cap text-cinis">
        {labels.map(([f, text], i) => (
          <span key={text} className={`absolute whitespace-nowrap ${i % 2 === 1 ? 'max-sm:hidden' : ''}`} style={{ left: `${f * 100}%` }}>
            {text}
          </span>
        ))}
      </div>
    </div>
  )
}

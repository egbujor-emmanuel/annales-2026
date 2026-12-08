import { useEffect, useMemo, useRef, useState } from 'react'
import { Board } from '../Board'
import { Ruler, type Tick } from '../Ruler'
import { entryFor, plural } from '../../lib/chronicle'
import type { Coat } from '../../lib/timeline'
import { ScrollTrigger, useGSAP, useReducedMotion } from '../../motion'
import { Chapter } from './Chapter'

interface TimeLapseProps {
  year: number
  siteName: string
  coats: readonly Coat[]
  ticks: readonly Tick[]
  /** How many versions qualified before thinning (production, or all when previews were needed). */
  sourceCount: number
  previewsIncluded: boolean
  offsetMinutes: number
  sitePicker: React.ReactNode
}

const VH_PER_COAT = 6
const MIN_VH = 160
/** Below this many coats, scroll-scrubbing feels empty; the board plays in place instead. */
const MIN_SCRUB_COATS = 12
const PLAY_MS = 900
const HOLD_END_MS = 2400
const MAX_VH = 700

/** The opening shot: scroll paints the site's year onto the board, coat by coat. */
export function TimeLapse({ year, siteName, coats, ticks, sourceCount, previewsIncluded, offsetMinutes, sitePicker }: TimeLapseProps) {
  const reduced = useReducedMotion()
  const scroller = useRef<HTMLDivElement>(null)
  const [index, setIndex] = useState(0)
  const runVh = useMemo(() => Math.min(MAX_VH, Math.max(MIN_VH, coats.length * VH_PER_COAT)), [coats.length])
  const sticky = !reduced && coats.length >= MIN_SCRUB_COATS
  const [playing, setPlaying] = useState(true)

  // Short histories play in place, looping, until the visitor takes over.
  useEffect(() => {
    if (sticky || reduced || !playing || coats.length < 2) return
    const atEnd = index >= coats.length - 1
    const t = window.setTimeout(() => setIndex(atEnd ? 0 : index + 1), atEnd ? HOLD_END_MS : PLAY_MS)
    return () => window.clearTimeout(t)
  }, [sticky, reduced, playing, index, coats.length])

  useGSAP(
    () => {
      if (!sticky || !scroller.current) {
        setIndex(reduced ? Math.max(0, coats.length - 1) : 0)
        return
      }
      setIndex(0)
      const trigger = ScrollTrigger.create({
        trigger: scroller.current,
        start: 'top top',
        end: 'bottom bottom',
        onUpdate: (self) => setIndex(Math.round(self.progress * (coats.length - 1))),
      })
      return () => trigger.kill()
    },
    { dependencies: [coats, reduced, sticky] },
  )

  const seek = (i: number): void => {
    if (!sticky || !scroller.current) {
      setPlaying(false)
      setIndex(i)
      return
    }
    const el = scroller.current
    const span = el.offsetHeight - window.innerHeight
    const top = el.getBoundingClientRect().top + window.scrollY
    window.scrollTo({ top: top + (span * i) / Math.max(1, coats.length - 1), behavior: 'auto' })
  }

  const current = coats[index]

  return (
    <Chapter id="time-lapse" title="The time-lapse" className="!pb-0">
      <div className="mt-4 flex flex-wrap items-baseline gap-x-6 gap-y-2">
        <p className="text-cinis">
          {previewsIncluded
            ? `${plural(coats.length, 'version')} of ${siteName}, previews and drafts included, because it had too few production deploys to fill the board.`
            : coats.length < sourceCount
              ? `${coats.length} of the ${sourceCount} production versions of ${siteName}, spread evenly across the year.`
              : `Every production version of ${siteName} this year: ${plural(coats.length, 'deploy')}.`}
        </p>
        {sitePicker}
      </div>
      <div ref={scroller} style={sticky ? { height: `${runVh}vh` } : undefined} className="relative mt-8">
        <div className={`${sticky ? 'sticky top-0 flex min-h-dvh flex-col justify-center' : ''} pb-10`}>
          <div className="grid grid-cols-1 gap-x-6 gap-y-6 md:grid-cols-12">
            <div className="md:col-span-8">
              <div className="p-[10px]">
                <Board coats={coats} index={index} offsetMinutes={offsetMinutes} />
              </div>
              <Ruler year={year} ticks={ticks} coats={coats} index={index} offsetMinutes={offsetMinutes} onSeek={seek} label={`${siteName} deploys in ${year}`} />
            </div>
            <div className="md:col-span-4 md:pt-4">
              <p className="entry" aria-live="polite">{current ? entryFor(current, offsetMinutes) : '—'}</p>
              {!sticky && coats.length > 1 && (
                <div className="mt-6 flex gap-3">
                  <button type="button" className="btn-quiet" onClick={() => seek(Math.max(0, index - 1))} disabled={index === 0}>
                    Previous
                  </button>
                  <button type="button" className="btn-quiet" onClick={() => seek(Math.min(coats.length - 1, index + 1))} disabled={index >= coats.length - 1}>
                    Next
                  </button>
                </div>
              )}
              {current?.permalink && (
                <p className="mt-6 text-cap">
                  <a className="link" href={current.permalink} target="_blank" rel="noopener noreferrer">
                    Open this version
                  </a>
                  <span className="text-cinis"> (Netlify still serves every deploy at its own address)</span>
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </Chapter>
  )
}

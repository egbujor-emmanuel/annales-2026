import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Board } from '../components/Board'
import { Masthead } from '../components/Masthead'
import { Plate, POLYBIUS } from '../components/Plate'
import { Ruler, type Tick } from '../components/Ruler'
import { useRedesigns } from '../hooks/useRedesigns'
import { beginSignIn } from '../lib/auth'
import { entryFor, plural } from '../lib/chronicle'
import { isFailure } from '../lib/failures'
import { coatsFrom } from '../lib/timeline'
import type { Deploy } from '../lib/types'
import { Link } from '../router'
import { useReducedMotion } from '../motion'

export interface OwnYear {
  siteName: string
  year: number
  readAt: string
  deploys: Deploy[]
}

const COAT_MS = 280
const HOLD_REDESIGN_MS = 1200
const HOLD_END_MS = 2600
const OFFSET = -new Date().getTimezoneOffset()

type Load = { status: 'loading' } | { status: 'ready'; data: OwnYear } | { status: 'failed' }

function useOwnYear(): Load {
  const [load, setLoad] = useState<Load>({ status: 'loading' })
  useEffect(() => {
    let live = true
    fetch('/data/own-year.json')
      .then((r) => (r.ok ? (r.json() as Promise<OwnYear>) : Promise.reject(new Error(String(r.status)))))
      .then((data) => live && setLoad({ status: 'ready', data }))
      .catch(() => live && setLoad({ status: 'failed' }))
    return () => {
      live = false
    }
  }, [])
  return load
}

export function SignInButton({ label = 'Sign in with Netlify' }: { label?: string }) {
  const [blocked, setBlocked] = useState(false)
  const start = (): void => {
    const url = beginSignIn(window.location.origin, window.sessionStorage)
    if (url) window.location.assign(url)
    else setBlocked(true)
  }
  return (
    <div>
      <button type="button" className="btn-primary" onClick={start}>
        {label}
      </button>
      {blocked && (
        <p role="alert" className="mt-3 text-cap text-cinis">
          Sign-in only works on the live site, because Netlify accepts one registered address. Open Annales at tabula-k7r2.netlify.app.
        </p>
      )}
    </div>
  )
}

export function Home() {
  const load = useOwnYear()
  const reduced = useReducedMotion()
  const deploys = useMemo(() => (load.status === 'ready' ? load.data.deploys : []), [load])
  const year = load.status === 'ready' ? load.data.year : new Date().getFullYear()
  const coats = useMemo(() => coatsFrom(deploys, { productionOnly: false }), [deploys])
  const ticks: Tick[] = useMemo(() => deploys.map((d) => ({ id: d.id, createdAt: d.created_at, failed: isFailure(d) })), [deploys])
  const redesigns = useRedesigns(coats)
  const holdAt = useMemo(() => {
    if (redesigns.status !== 'done') return new Set<string>()
    return new Set(redesigns.redesigns.map((r) => r.afterId))
  }, [redesigns])

  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(true)
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => {
    if (coats.length > 0) setIndex(reduced ? coats.length - 1 : 0)
  }, [coats.length, reduced])

  useEffect(() => {
    window.clearTimeout(timer.current)
    if (reduced || !playing || coats.length < 2) return
    const atEnd = index >= coats.length - 1
    const wait = atEnd ? HOLD_END_MS : holdAt.has(coats[index]?.id) ? HOLD_REDESIGN_MS : COAT_MS
    timer.current = window.setTimeout(() => setIndex(atEnd ? 0 : index + 1), wait)
    return () => window.clearTimeout(timer.current)
  }, [index, playing, reduced, coats, holdAt])

  const seek = useCallback((i: number) => {
    setPlaying(false)
    setIndex(i)
  }, [])

  const current = coats[index]
  const failed = ticks.filter((t) => t.failed).length

  return (
    <div className="min-h-dvh">
      <Masthead />
      <main className="mx-auto grid max-w-[1280px] grid-cols-1 gap-x-6 gap-y-10 px-4 pb-20 pt-10 sm:px-8 md:grid-cols-12 md:pt-14">
        <section aria-label="Annales’s own build history" className="md:col-span-7">
          <div className="p-[10px]">
            <Board coats={coats} index={index} offsetMinutes={OFFSET} />
          </div>
          <Ruler
            year={year}
            ticks={ticks}
            coats={coats}
            index={index}
            offsetMinutes={OFFSET}
            onSeek={seek}
            label="Annales’s deploys this year"
          />
          <div className="mt-5 flex flex-wrap items-center gap-3">
            {reduced ? (
              <>
                <button type="button" className="btn-quiet" onClick={() => seek(Math.max(0, index - 1))} disabled={index === 0}>
                  Previous
                </button>
                <button type="button" className="btn-quiet" onClick={() => seek(Math.min(coats.length - 1, index + 1))} disabled={index >= coats.length - 1}>
                  Next
                </button>
              </>
            ) : (
              <button type="button" className="btn-quiet" onClick={() => setPlaying((p) => !p)} disabled={coats.length < 2}>
                {playing ? 'Pause' : 'Play'}
              </button>
            )}
            <p className="text-cap text-cinis">
              {load.status === 'ready' && (
                <>
                  This is Annales’s own build history, read from Netlify: {plural(deploys.length, 'deploy')}
                  {failed > 0 ? `, ${failed} failed` : ''}.
                </>
              )}
              {load.status === 'failed' && 'Our own history didn’t load. Sign in to see yours.'}
            </p>
          </div>
        </section>

        <section className="md:col-span-4 md:col-start-9">
          <h1 className="text-h2 font-semibold tracking-[-0.01em] text-balance">
            Netlify kept every version of everything you shipped this year. Annales plays it back.
          </h1>
          <p className="measure mt-5 text-cinis">
            Sign in and your own sites repaint themselves, deploy by deploy, through {year}. Annales finds the days they were redesigned, the
            builds that fought back, and where your year sits among other builders.
          </p>
          <div className="mt-8">
            <SignInButton />
            <p className="mt-3 text-cap text-cinis">
              Your Netlify token stays in this browser tab. <Link href="/how#privacy" className="link">What Annales reads</Link>
            </p>
          </div>
          <p className="entry mt-12 min-h-[4.2em] text-ink" aria-live="off">
            {current ? entryFor(current, OFFSET, 'we') : load.status === 'loading' ? '' : '—'}
          </p>
          {redesigns.status === 'done' && redesigns.redesigns.length > 0 && (
            <p className="mt-3 text-cap text-cinis">
              The board pauses on the {plural(redesigns.redesigns.length, 'coat')} that changed the most, found by comparing screenshots in your
              browser.
            </p>
          )}
        </section>
        <Plate
          source={POLYBIUS}
          sizes="(min-width: 768px) 58vw, 100vw"
          className="md:col-span-7 md:mt-10"
          caption="Election notices on the house of Julius Polybius, Via dell’Abbondanza, Pompeii, painted before AD 79."
        />
        <section aria-labelledby="wall" className="md:col-span-4 md:col-start-9 md:mt-10">
          <h2 id="wall" className="text-body font-semibold">
            Why the board looks like a wall
          </h2>
          <p className="measure mt-3 text-cinis">
            In Pompeii, news went up in red paint on whitewashed walls. When a notice went out of date the wall was whitened and the next one
            painted over it, so old letters show through new ones. Each deploy is a coat like that, and Netlify keeps every one.
          </p>
          <p className="mt-3 text-cap">
            <Link href="/how#name" className="link">
              Where the name comes from
            </Link>
          </p>
        </section>
      </main>
    </div>
  )
}

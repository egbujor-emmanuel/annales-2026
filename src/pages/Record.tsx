import { useEffect, useMemo, useState } from 'react'
import { Board } from '../components/Board'
import { Masthead } from '../components/Masthead'
import { callApi } from '../lib/apiClient'
import { dayMonth, monthName, plural } from '../lib/chronicle'
import { shareRecord, type ShareRecord } from '../lib/contract'
import type { Coat } from '../lib/timeline'
import { Link } from '../router'
import { useReducedMotion } from '../motion'
import { SignInButton } from './Home'

const FRAME_MS = 420
/** Annales's own build-week record, linked from the empty state and /judges. */
const SAMPLE_RECORD_ID = 'UdiTWXujBJ'
type Load = { status: 'loading' } | { status: 'ready'; data: ShareRecord } | { status: 'missing' } | { status: 'failed' }

export default function Record({ id }: { id: string }) {
  const [load, setLoad] = useState<Load>({ status: 'loading' })
  const [index, setIndex] = useState(0)
  const reduced = useReducedMotion()
  const [playing, setPlaying] = useState(true)
  const [hidden, setHidden] = useState(() => document.hidden)

  useEffect(() => {
    let live = true
    setLoad({ status: 'loading' })
    const controller = new AbortController()
    callApi(`/api/share/${id}`, shareRecord, undefined, undefined, controller.signal).then((r) => {
      if (!live) return
      if (r.ok) setLoad({ status: 'ready', data: r.data })
      else setLoad(r.status === 404 ? { status: 'missing' } : { status: 'failed' })
    })
    return () => {
      live = false
      controller.abort()
    }
  }, [id])

  useEffect(() => {
    const on = (): void => setHidden(document.hidden)
    document.addEventListener('visibilitychange', on)
    return () => document.removeEventListener('visibilitychange', on)
  }, [])

  // Records carry screenshots without dates, so the Board describes frames by position.
  const coats: Coat[] = useMemo(
    () =>
      load.status === 'ready'
        ? load.data.frames.map((url, i) => ({
            id: `${i}`,
            siteId: '',
            createdAt: `${load.data.year}-01-01T00:00:00Z`,
            title: null,
            state: 'ready',
            context: 'production',
            screenshot: url,
            permalink: null,
          }))
        : [],
    [load],
  )

  useEffect(() => {
    if (reduced || coats.length < 2) {
      setIndex(Math.max(0, coats.length - 1))
      return
    }
    if (!playing || hidden) return
    const t = window.setInterval(() => setIndex((i) => (i + 1) % coats.length), FRAME_MS)
    return () => window.clearInterval(t)
  }, [coats.length, reduced, playing, hidden])

  return (
    <div className="min-h-dvh">
      <Masthead />
      <main className="mx-auto max-w-[1280px] px-4 pb-24 pt-12 sm:px-8">
        {load.status === 'loading' && (
          <p role="status" className="text-cinis">
            Opening the record…
          </p>
        )}
        {load.status === 'missing' && <p className="entry">There’s no record at this address.</p>}
        {load.status === 'failed' && (
          <p className="entry" role="alert">
            The record didn’t load. Reload the page in a minute.
          </p>
        )}
        {load.status === 'ready' && (
          <div className="grid grid-cols-1 gap-x-6 gap-y-10 md:grid-cols-12">
            <div className="md:col-span-7">
              <div className="p-[10px]">
                <Board coats={coats} index={index} offsetMinutes={0} undated />
              </div>
              {!reduced && coats.length > 1 && (
                <button type="button" className="btn-quiet mt-4" aria-pressed={!playing} onClick={() => setPlaying((p) => !p)}>
                  {playing ? 'Pause' : 'Play'}
                </button>
              )}
            </div>
            <div className="md:col-span-4 md:col-start-9">
              <h1 className="t-year text-minium">{load.data.year}</h1>
              <p className="entry mt-6">
                {load.data.siteName}, in {plural(load.data.total, 'deploy')}.
              </p>
              <ul className="mt-6 space-y-2">
                <li>{plural(load.data.production, 'production deploy')}</li>
                <li>{plural(load.data.activeDays, 'day')} with a deploy</li>
                {load.data.busiestMonth && <li>Busiest in {monthName(load.data.busiestMonth - 1)}</li>}
                <li className={load.data.failed > 0 ? 'text-sil' : ''}>{plural(load.data.failed, 'failed build')}</li>
              </ul>
              <p className="mt-6 text-cap text-cinis">
                Kept in Netlify Database since {new Date(load.data.keptSince).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })};
                loaded {plural(load.data.views, 'time')}.
              </p>
              {id === SAMPLE_RECORD_ID && <p className="mt-3 text-cap text-cinis">This is Annales’s own build week, published by the team that made it.</p>}
            </div>
            {load.data.redesigns.length > 0 && (
              <section className="md:col-span-12" aria-labelledby="rd">
                <h2 id="rd" className="text-h2 font-semibold tracking-[-0.01em]">
                  The redesigns
                </h2>
                <ol className="mt-10 space-y-14">
                  {load.data.redesigns.map((r) => (
                    <li key={r.after} className="grid grid-cols-1 gap-6 md:grid-cols-12">
                      <div className="grid grid-cols-2 gap-4 md:col-span-8">
                        <div className="p-[10px]">
                          <div className="board">
                            <img src={r.before} alt="Before" width={960} height={600} loading="lazy" crossOrigin="anonymous" />
                          </div>
                        </div>
                        <div className="p-[10px]">
                          <div className="board">
                            <img src={r.after} alt="After" width={960} height={600} loading="lazy" crossOrigin="anonymous" />
                          </div>
                        </div>
                      </div>
                      <div className="md:col-span-4">
                        <p className="entry">On {dayMonth(r.dateIso, 0)} the site changed.</p>
                        {r.line && (
                          <p className="mt-3 measure">
                            {r.line}{' '}
                            <Link href="/how#ai" className="ai-mark link">
                              Read by AI
                            </Link>
                          </p>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              </section>
            )}
            <section className="md:col-span-12">
              <p className="measure text-cinis">Every frame above is a real Netlify deploy screenshot. Play back your own year:</p>
              <div className="mt-6">
                <SignInButton />
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  )
}

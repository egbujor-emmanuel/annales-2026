import { useEffect, useState } from 'react'
import type { RedesignState } from '../../hooks/useRedesigns'
import { callApi } from '../../lib/apiClient'
import { dayMonth, plural } from '../../lib/chronicle'
import { explainResponse, type ExplainResponse } from '../../lib/contract'
import type { Coat } from '../../lib/timeline'
import { Link } from '../../router'
import { Chapter } from './Chapter'
import { Compare } from './Compare'

interface RedesignsProps {
  siteName: string
  coats: readonly Coat[]
  state: RedesignState
  offsetMinutes: number
  onLines?: (lines: Record<string, string | null>) => void
  /** Whether the year's first and latest versions (the ending's pair) differ: undefined while checking, null if unknown or another site. */
  endsChanged?: boolean | null
}

function Permalink({ coat, label, name }: { coat: Coat; label: string; name: string }) {
  if (!coat.permalink) return null
  return (
    <>
      {' '}
      <a className="link" href={coat.permalink} target="_blank" rel="noopener noreferrer" aria-label={name}>
        {label}
      </a>
    </>
  )
}

type Line = { status: 'loading' } | { status: 'done'; res: ExplainResponse } | { status: 'failed' }

function Moment({
  before,
  after,
  rank,
  offsetMinutes,
  siteName,
  onLine,
}: {
  before: Coat
  after: Coat
  rank: number
  offsetMinutes: number
  siteName: string
  onLine: (id: string, line: string | null) => void
}) {
  const [line, setLine] = useState<Line>({ status: 'loading' })
  useEffect(() => {
    let live = true
    // Abort on site switch or unmount, so an abandoned explanation isn't still paid for.
    const controller = new AbortController()
    callApi('/api/explain', explainResponse, { before: before.screenshot, after: after.screenshot }, undefined, controller.signal).then((r) => {
      if (!live) return
      setLine(r.ok ? { status: 'done', res: r.data } : { status: 'failed' })
      onLine(after.id, r.ok ? r.data.line : null)
    })
    return () => {
      live = false
      controller.abort()
    }
  }, [before.screenshot, after.screenshot, after.id, onLine])

  const when = dayMonth(after.createdAt, offsetMinutes)
  const was = dayMonth(before.createdAt, offsetMinutes)
  const lead = rank === 0 ? `On ${when} ${siteName} changed the most.` : `On ${when} it changed again.`
  return (
    <li className="grid grid-cols-1 gap-x-6 gap-y-5 md:grid-cols-12">
      <figure className="md:col-span-8">
        <div className="p-[10px]">
          <Compare
            label={`Compare ${siteName} before and after ${when}`}
            before={{ src: before.screenshot, alt: `${siteName} before, ${was}`, label: 'Before' }}
            after={{ src: after.screenshot, alt: `${siteName} after, ${when}`, label: 'After' }}
          />
        </div>
        <figcaption className="measure mt-4 text-cap text-cinis">
          <span className="block">
            Before, {was}.<Permalink coat={before} label="Open it." name={`Open the version before, ${was}`} /> After, {when}.
            <Permalink coat={after} label="Open it." name={`Open the version after, ${when}`} />
          </span>
          <span className="block">Drag the line, or focus the red handle and use the arrow keys.</span>
        </figcaption>
      </figure>
      <div className="md:col-span-4">
        <p className="entry">{lead}</p>
        <p className="mt-4 measure">
          {line.status === 'loading' && <span className="text-cinis">Reading both screenshots…</span>}
          {line.status === 'done' && line.res.line && (
            <>
              {line.res.line}{' '}
              <Link href="/how#ai" className="ai-mark link">
                Written by AI
              </Link>
            </>
          )}
          {((line.status === 'done' && !line.res.line) || line.status === 'failed') && (
            <span className="text-cinis">The written explanation is paused right now; the change above was found by comparing pixels.</span>
          )}
        </p>
      </div>
    </li>
  )
}

/** The biggest visual changes, found deterministically in the browser; the model only describes them. */
export function Redesigns({ siteName, coats, state, offsetMinutes, onLines, endsChanged = null }: RedesignsProps) {
  const none = state.status === 'done' && state.redesigns.length === 0 && state.compared >= 2
  // No single deploy crossed the line, but the first and latest versions are far apart: it changed a little at a time.
  const gradual = none && endsChanged === true
  const [lines, setLines] = useState<Record<string, string | null>>({})
  const onLine = useState(() => (id: string, line: string | null) => setLines((prev) => ({ ...prev, [id]: line })))[0]
  useEffect(() => onLines?.(lines), [lines, onLines])
  const byId = new Map(coats.map((c) => [c.id, c]))

  return (
    <Chapter
      id="redesigns"
      title={
        state.status === 'done' && state.redesigns.length > 0
          ? `${siteName} changed its look ${state.redesigns.length === 1 ? 'once' : `${state.redesigns.length} times`}.`
          : none && endsChanged === undefined
            ? `Looking for the days ${siteName} changed.`
            : gradual
              ? `${siteName} changed a little at a time.`
              : state.status === 'done'
                ? `${siteName} kept its look.`
                : `Looking for the days ${siteName} changed.`
      }
    >
      {state.status === 'reading' && (
        <p className="mt-4 text-cinis" role="status">
          Comparing screenshots in your browser: {state.done} of {state.total}.
        </p>
      )}
      {state.status === 'unsupported' && (
        <p className="mt-4 text-cinis">This browser can’t compare screenshots. Try a current Chrome, Edge, Firefox or Safari.</p>
      )}
      {state.status === 'failed' && <p className="mt-4 text-cinis">The screenshot comparison stopped before it finished. Reload the page to run it again.</p>}
      {none && endsChanged !== undefined && (
        <p className="mt-4 measure text-cinis">
          {gradual
            ? `No single deploy changed ${siteName} enough to count as a redesign, but its first and latest versions look clearly different: they’re side by side at the end`
            : `${siteName} kept its look: no two consecutive versions differ enough to count as a redesign`}{' '}
          ({plural(state.compared, 'screenshot')} compared
          {state.unreadable > 0 ? `, ${state.unreadable} couldn’t be read` : ''}).
        </p>
      )}
      {state.status === 'done' && state.redesigns.length === 0 && state.compared < 2 && (
        <p className="mt-4 measure text-cinis">
          There aren’t two readable screenshots of {siteName} to compare
          {state.unreadable > 0 ? ` (${plural(state.unreadable, 'screenshot')} couldn’t be read)` : ''}, so there’s no redesign to show.
        </p>
      )}
      {state.status === 'done' && state.redesigns.length > 0 && (
        <>
          <p className="mt-4 measure text-cinis">
            Annales compared {plural(state.compared, 'screenshot')} pixel by pixel and kept the {plural(state.redesigns.length, 'change')} that moved the most.
          </p>
          <ol className="mt-12 space-y-20">
            {state.redesigns.map((r, i) => {
              const before = byId.get(r.beforeId)
              const after = byId.get(r.afterId)
              return before && after ? (
                <Moment key={r.afterId} before={before} after={after} rank={i} offsetMinutes={offsetMinutes} siteName={siteName} onLine={onLine} />
              ) : null
            })}
          </ol>
        </>
      )}
    </Chapter>
  )
}

import { useEffect, useMemo, useState } from 'react'
import { accountDigest, callApi, failureText } from '../../lib/apiClient'
import { cohortLine, referenceLine } from '../../lib/chronicle'
import { compareWithReference, type ReferenceComparison, type ReferenceSite } from '../../lib/window'
import { cohortResponse, type CohortMetric, type CohortResponse, type CohortSubmission } from '../../lib/contract'
import { Link } from '../../router'
import { Chapter } from './Chapter'

const SHOWN: [CohortMetric, string][] = [
  ['total', 'Deploys'],
  ['activeDays', 'Days with a deploy'],
  ['longestDayStreak', 'Longest run of days'],
  ['redesigns', 'Redesigns'],
]

type Entry = Omit<CohortSubmission, 'accountDigest'>
/** `sent` is the entry as submitted, so later changes on the page can't relabel a result that belongs to it. */
type Phase = { status: 'idle' } | { status: 'sending' } | { status: 'done'; res: CohortResponse; sent: Entry } | { status: 'failed'; text: string }

interface CohortProps {
  accountIds: readonly string[]
  entry: Entry
  /** Why joining isn't possible yet, or null when the counts are final. */
  waiting: string | null
  /** The visitor's ready production deploys (ISO times), for the like-with-like reference line. */
  productionDates: readonly string[]
  /** First day of the visitor's record (see lib/window). */
  recordFrom: string
}

/** The reference sites' per-day production counts, from the same baked file the start page plays. */
function useReference(productionDates: readonly string[], recordFrom: string): ReferenceComparison | null {
  const [data, setData] = useState<{ refs: ReferenceSite[]; readOn: string } | null>(null)
  useEffect(() => {
    let live = true
    fetch('/data/public-year.json')
      .then((r) => (r.ok ? (r.json() as Promise<{ readAt?: unknown; frames?: { site?: unknown; since?: unknown; days?: unknown }[] }>) : null))
      .then((d) => {
        if (!live || !d || !Array.isArray(d.frames) || typeof d.readAt !== 'string') return
        const refs = d.frames.flatMap((f) =>
          typeof f.site === 'string' && typeof f.since === 'string' && f.days && typeof f.days === 'object'
            ? [{ site: f.site, since: f.since, days: f.days as Record<string, number> }]
            : [],
        )
        setData({ refs, readOn: d.readAt.slice(0, 10) })
      })
      .catch(() => undefined) // The reference line is optional; without the file the act simply doesn't show it.
    return () => {
      live = false
    }
  }, [])
  return useMemo(() => (data ? compareWithReference(productionDates, recordFrom, data.refs, data.readOn) : null), [data, productionDates, recordFrom])
}

export function Cohort({ accountIds, entry, waiting, productionDates, recordFrom }: CohortProps) {
  const [phase, setPhase] = useState<Phase>({ status: 'idle' })
  const reference = useReference(productionDates, recordFrom)
  const referenceText = reference ? referenceLine(reference) : null

  const join = async (): Promise<void> => {
    if (waiting) return
    const sent = { ...entry }
    setPhase({ status: 'sending' })
    let digest: string
    try {
      digest = await accountDigest(accountIds)
    } catch {
      setPhase({ status: 'failed', text: 'Your counts weren’t sent: this browser couldn’t hash your account id, so nothing left the page.' })
      return
    }
    const r = await callApi('/api/cohort', cohortResponse, { ...sent, accountDigest: digest })
    setPhase(r.ok ? { status: 'done', res: r.data, sent } : { status: 'failed', text: failureText(r.status, 'Your counts weren’t compared') })
  }

  return (
    <Chapter id="among-everyone" title="Where your year sits among other builders.">
      {referenceText && <p className="entry mt-6 !max-w-[52ch]">{referenceText}</p>}
      {phase.status !== 'done' && (
        <>
          <p className="measure mt-4 text-cinis">
            Compare your year with every builder who chose to add their counts here. Only these eight counts are sent, under a one-way hash of your account id.
            No names, sites or titles.{' '}
            <Link href="/how#cohort" className="link">
              Exactly what’s stored
            </Link>
          </p>
          <div className="mt-8">
            <button type="button" className="btn-primary" onClick={join} disabled={waiting !== null || phase.status === 'sending'}>
              {phase.status === 'sending' ? 'Comparing…' : 'Add my counts and compare'}
            </button>
            {waiting && <p className="mt-3 text-cap text-cinis">{waiting}</p>}
            {phase.status === 'failed' && (
              <p role="alert" className="mt-3 text-cap text-cinis">
                {phase.text}
              </p>
            )}
          </div>
        </>
      )}
      {phase.status === 'done' && (
        <ul className="mt-10 max-w-[48rem] space-y-6">
          {SHOWN.map(([metric, label]) => (
            <li key={metric} className="grid grid-cols-1 gap-1 sm:grid-cols-[14rem_1fr] sm:gap-6">
              <span className="font-semibold">
                {label}: <span className="num font-normal">{phase.sent[metric].toLocaleString('en-GB')}</span>
              </span>
              <span className="text-cinis">{cohortLine(phase.res.percentiles[metric])}</span>
            </li>
          ))}
        </ul>
      )}
    </Chapter>
  )
}

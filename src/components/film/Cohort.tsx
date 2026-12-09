import { useEffect, useState } from 'react'
import { accountDigest, callApi, failureText } from '../../lib/apiClient'
import { cohortLine, plural } from '../../lib/chronicle'
import { publicStanding, type PublicStanding } from '../../lib/cohort'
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
}

/** The reference sites' real production counts, from the same baked file the start page plays. */
function usePublicStanding(production: number): PublicStanding | null {
  const [sites, setSites] = useState<{ site: string; productionDeploys: number }[]>([])
  useEffect(() => {
    let live = true
    fetch('/data/public-year.json')
      .then((r) => (r.ok ? (r.json() as Promise<{ frames?: { site?: unknown; productionDeploys?: unknown }[] }>) : null))
      .then((d) => {
        if (!live || !d || !Array.isArray(d.frames)) return
        setSites(d.frames.flatMap((f) => (typeof f.site === 'string' && typeof f.productionDeploys === 'number' ? [{ site: f.site, productionDeploys: f.productionDeploys }] : [])))
      })
      .catch(() => undefined) // The reference line is optional; without the file the act simply doesn't show it.
    return () => {
      live = false
    }
  }, [])
  return publicStanding(production, sites)
}

export function Cohort({ accountIds, entry, waiting }: CohortProps) {
  const [phase, setPhase] = useState<Phase>({ status: 'idle' })
  const reference = usePublicStanding(entry.production)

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
      {reference && (
        <p className="entry mt-6 !max-w-[52ch]">
          {`For scale: you made ${plural(entry.production, 'production deploy')} this year, more than ${reference.below} of the ${reference.n} public open-source sites on the start page. They made between ${reference.quietest.count.toLocaleString('en-GB')} (${reference.quietest.site}) and ${reference.busiest.count.toLocaleString('en-GB')} (${reference.busiest.site}).`}
        </p>
      )}
      {phase.status !== 'done' && (
        <>
          <p className="measure mt-4 text-cinis">
            Compare your year with every builder who has opened Annales. Only these eight counts are sent, under a one-way hash of your account id. No
            names, sites or titles.{' '}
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

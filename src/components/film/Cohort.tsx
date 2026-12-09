import { useState } from 'react'
import { accountDigest, callApi } from '../../lib/apiClient'
import { cohortLine } from '../../lib/chronicle'
import { cohortResponse, type CohortMetric, type CohortResponse, type CohortSubmission } from '../../lib/contract'
import { Link } from '../../router'
import { Chapter } from './Chapter'

const SHOWN: [CohortMetric, string][] = [
  ['total', 'Deploys'],
  ['activeDays', 'Days with a deploy'],
  ['longestDayStreak', 'Longest run of days'],
  ['redesigns', 'Redesigns'],
]

type Phase = { status: 'idle' } | { status: 'sending' } | { status: 'done'; res: CohortResponse } | { status: 'failed' }

interface CohortProps {
  accountIds: readonly string[]
  entry: Omit<CohortSubmission, 'accountDigest'>
  /** Why joining isn't possible yet, or null when the counts are final. */
  waiting: string | null
}

export function Cohort({ accountIds, entry, waiting }: CohortProps) {
  const [phase, setPhase] = useState<Phase>({ status: 'idle' })

  const join = async (): Promise<void> => {
    if (waiting) return
    setPhase({ status: 'sending' })
    const r = await callApi('/api/cohort', cohortResponse, { ...entry, accountDigest: await accountDigest(accountIds) })
    setPhase(r.ok ? { status: 'done', res: r.data } : { status: 'failed' })
  }

  return (
    <Chapter id="among-everyone" title="Where your year sits among other builders.">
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
                The comparison table didn’t answer. Try again in a minute.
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
                {label}: <span className="num font-normal">{entry[metric].toLocaleString('en-GB')}</span>
              </span>
              <span className="text-cinis">{cohortLine(phase.res.percentiles[metric])}</span>
            </li>
          ))}
        </ul>
      )}
    </Chapter>
  )
}

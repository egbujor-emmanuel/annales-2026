import { cleanTitle, dayMonth, plural } from '../../lib/chronicle'
import { commitHeadline } from '../../lib/reel'
import { CAUSE_TEXT, groupFailures } from '../../lib/failures'
import type { Deploy, Site } from '../../lib/types'
import type { YearSummary } from '../../lib/year'
import { Chapter, Figure } from './Chapter'

interface HardOnesProps {
  deploys: readonly Deploy[]
  summary: YearSummary
  sites: ReadonlyMap<string, Site>
  offsetMinutes: number
  /** The build that ended the longest failed streak, when it ended in a success. */
  recovery?: Deploy | null
  /** When Netlify no longer keeps the whole year: the first day it still holds, as display text. */
  since?: string | null
  /** The same day as an ISO date, to count deploys over the same days as the failures. */
  recordFrom?: string | null
}

export function HardOnes({ deploys, summary, sites, offsetMinutes, recovery = null, since = null, recordFrom = null }: HardOnesProps) {
  const groups = groupFailures(deploys)
  const streak = summary.longestFailStreak
  const max = Math.max(1, ...groups.map((g) => g.count))

  if (summary.failed === 0) {
    return (
      <Chapter id="hard-ones" title={since ? `No failed build on record since ${since}.` : 'Not one build failed this year.'}>
        <p className="mt-4 text-cap text-cinis">Cancelled and skipped builds aren’t counted as failures.</p>
      </Chapter>
    )
  }

  const streakSite = streak ? (sites.get(streak.siteId)?.name ?? 'one site') : null
  return (
    <Chapter id="hard-ones" title={`${plural(summary.failed, 'build')} broke ${since ? `since ${since}` : 'along the way'}.`}>
      <div className="mt-10 grid grid-cols-1 gap-x-6 gap-y-12 md:grid-cols-12">
        <div className="space-y-8 md:col-span-5">
          <Figure
            value={summary.failed.toLocaleString('en-GB')}
            unit={`failed ${summary.failed === 1 ? 'build' : 'builds'}, of ${plural(recordFrom ? deploys.filter((d) => d.created_at >= recordFrom).length : summary.total, 'deploy')}${since ? ` since ${since}` : ''}`}
            tone="sil"
          />
          {streak && streak.count > 1 && (
            <p className="entry">
              {streak.endedWithSuccess
                ? `${streakSite} failed ${streak.count} times in a row before it shipped on ${dayMonth(streak.toIso, offsetMinutes)}.`
                : `${streakSite} failed ${streak.count} times in a row from ${dayMonth(streak.fromIso, offsetMinutes)}.`}
            </p>
          )}
          {streak && streak.count > 1 && recovery && cleanTitle(commitHeadline(recovery.title)) && (
            <p className="measure">The deploy that got it building again: “{cleanTitle(commitHeadline(recovery.title))}”.</p>
          )}
          <p className="text-cap text-cinis">Cancelled and skipped builds aren’t counted as failures.</p>
        </div>
        <div className="md:col-span-6 md:col-start-7">
          <h3 className="text-body font-semibold">Why they failed</h3>
          {groups.every((g) => g.cause === 'unrecorded') ? (
            <p className="mt-4 measure text-cinis">Netlify’s record holds no error message for these builds, so there’s no cause to group them by.</p>
          ) : (
            <ul className="mt-5 space-y-5">
              {groups.map((g) => (
                <li key={g.cause}>
                  <div className="grid grid-cols-[1fr_3.5rem] items-baseline gap-4">
                    <span>{CAUSE_TEXT[g.cause]}</span>
                    <span className="num text-right text-sil">{g.count.toLocaleString('en-GB')}</span>
                  </div>
                  <span aria-hidden className="mt-2 block h-[6px] rounded-[1px] bg-sil" style={{ width: `${(g.count / max) * 100}%` }} />
                  {g.example && (
                    <p className="mt-2 truncate text-cap text-cinis" title={g.example}>
                      {g.example}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Chapter>
  )
}

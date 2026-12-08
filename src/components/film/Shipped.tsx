import { useEffect, useMemo, useState } from 'react'
import { callApi } from '../../lib/apiClient'
import { cleanTitle, monthName, plural } from '../../lib/chronicle'
import { classifyResponse } from '../../lib/contract'
import { preClassify } from '../../lib/titles'
import type { Deploy, TitleLabel } from '../../lib/types'
import type { YearSummary } from '../../lib/year'
import { Link } from '../../router'
import { Chapter, Figure } from './Chapter'

const MAX_AI_TITLES = 60

const LABEL_TEXT: Record<TitleLabel, string> = {
  feature: 'Features',
  fix: 'Fixes',
  content: 'Content',
  chore: 'Housekeeping',
  dependency: 'Dependency updates',
  revert: 'Reverts',
  merge: 'Merges',
  other: 'Other',
}

const SOURCE_TEXT: Record<string, string> = { github: 'GitHub', gitlab: 'GitLab', bitbucket: 'Bitbucket', cli: 'the CLI', api: 'the API', unknown: 'unrecorded' }

type Labels = { status: 'loading' } | { status: 'done'; counts: [TitleLabel, number][]; titled: number; ai: boolean }

function useLabels(deploys: readonly Deploy[]): Labels {
  const titles = useMemo(() => deploys.map((d) => cleanTitle(d.title || d.commit_message || null)).filter((t): t is string => t !== null), [deploys])
  const [labels, setLabels] = useState<Labels>({ status: 'loading' })
  useEffect(() => {
    let live = true
    const pre = titles.map((t) => preClassify(t))
    const unknown = [...new Set(titles.filter((_, i) => pre[i] === null))].slice(0, MAX_AI_TITLES)
    const finish = (byTitle: Map<string, TitleLabel>, ai: boolean): void => {
      const counts = new Map<TitleLabel, number>()
      titles.forEach((t, i) => {
        const l = pre[i] ?? byTitle.get(t) ?? 'other'
        counts.set(l, (counts.get(l) ?? 0) + 1)
      })
      if (live) setLabels({ status: 'done', counts: [...counts.entries()].sort((a, b) => b[1] - a[1]), titled: titles.length, ai })
    }
    if (unknown.length === 0) finish(new Map(), false)
    else
      callApi('/api/classify', classifyResponse, { titles: unknown }).then((r) => {
        const ok = r.ok && r.data.labels.length === unknown.length
        finish(ok ? new Map(unknown.map((t, i) => [t, r.data.labels[i]])) : new Map(), ok && r.data.source !== 'paused')
      })
    return () => {
      live = false
    }
  }, [titles])
  return labels
}

function hours(seconds: number): string {
  if (seconds < 60) return plural(seconds, 'second')
  if (seconds < 3600) return plural(Math.round(seconds / 60), 'minute')
  return plural(Math.round(seconds / 360) / 10, 'hour')
}

export function Shipped({ deploys, summary }: { deploys: readonly Deploy[]; summary: YearSummary }) {
  const labels = useLabels(deploys)
  const max = labels.status === 'done' ? Math.max(1, ...labels.counts.map(([, n]) => n)) : 1

  return (
    <Chapter id="shipped" title="What you shipped">
      <div className="mt-10 grid grid-cols-1 gap-x-6 gap-y-12 md:grid-cols-12">
        <div className="space-y-8 md:col-span-5">
          <Figure value={summary.total.toLocaleString('en-GB')} unit={`deploys, ${summary.production.toLocaleString('en-GB')} to production`} />
          <Figure value={summary.activeDays.toLocaleString('en-GB')} unit={`${summary.activeDays === 1 ? 'day' : 'days'} with a deploy; the longest run was ${plural(summary.longestDayStreak, 'day')}`} />
          {summary.busiestMonth && (
            <p className="entry">
              {monthName(summary.busiestMonth.month)} was the busiest month, with {plural(summary.busiestMonth.count, 'deploy')}.
            </p>
          )}
          {summary.nightDeploys > 0 && <p className="measure">{plural(summary.nightDeploys, 'deploy')} went out between midnight and 5 a.m. your time.</p>}
          {summary.buildSeconds !== null && summary.buildSeconds > 0 && <p className="measure">Netlify spent {hours(summary.buildSeconds)} building them.</p>}
          {summary.agentDeploys > 0 && (
            <p className="measure">Netlify Agent Runners made {plural(summary.agentDeploys, 'deploy')} of them for you.</p>
          )}
          {summary.sources.length > 0 && (
            <p className="text-cap text-cinis">
              Triggered from {summary.sources.map((s) => `${SOURCE_TEXT[s.source] ?? s.source} (${s.count.toLocaleString('en-GB')})`).join(', ')}.
            </p>
          )}
        </div>

        <div className="md:col-span-6 md:col-start-7">
          <h3 className="text-body font-semibold">By what the deploy said it did</h3>
          {labels.status === 'loading' && <p className="mt-4 text-cinis" role="status">Sorting deploy titles…</p>}
          {labels.status === 'done' && labels.titled === 0 && (
            <p className="mt-4 measure text-cinis">None of this year’s deploys carried a title or commit message, so there’s nothing to sort. Deploys from Git usually do.</p>
          )}
          {labels.status === 'done' && labels.titled > 0 && (
            <>
              <ul className="mt-5 space-y-3">
                {labels.counts.map(([label, n]) => (
                  <li key={label} className="grid grid-cols-[9.5rem_1fr_3.5rem] items-center gap-4">
                    <span>{LABEL_TEXT[label]}</span>
                    <span aria-hidden className="h-[6px] rounded-[1px] bg-ink" style={{ width: `${(n / max) * 100}%` }} />
                    <span className="num text-right">{n.toLocaleString('en-GB')}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-5 text-cap text-cinis">
                From {plural(labels.titled, 'titled deploy')}. Common patterns are sorted by rules
                {labels.ai ? (
                  <>
                    ; the rest by AI.{' '}
                    <Link href="/how#ai" className="link">
                      How
                    </Link>
                  </>
                ) : (
                  '.'
                )}
              </p>
            </>
          )}
        </div>
      </div>
    </Chapter>
  )
}

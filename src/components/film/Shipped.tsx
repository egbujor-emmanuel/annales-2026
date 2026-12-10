import { useEffect, useMemo, useRef, useState } from 'react'
import { callApi } from '../../lib/apiClient'
import { cleanTitle, monthName, plural } from '../../lib/chronicle'
import { classifyResponse } from '../../lib/contract'
import { preClassify, titlesToAsk } from '../../lib/titles'
import type { Deploy, TitleLabel } from '../../lib/types'
import type { YearSummary } from '../../lib/year'
import { Link } from '../../router'
import { Chapter } from './Chapter'

/** The most frequent unsorted titles go to the model first, in requests of AI_BATCH (the API's limit). */
/** Every distinct title the rules can't place is asked about; this only bounds a pathological account. */
const MAX_AI_TITLES = 2000
const AI_BATCH = 60
/** Classify requests in flight at once. */
const AI_LANES = 3
/** A batch refused by the rate limit waits out the window and tries again, at most this many times. */
const RATE_LIMIT_RETRIES = 2
const RATE_LIMIT_WAIT_MS = 30_000

function pause(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms)
    signal.addEventListener('abort', () => (clearTimeout(timer), resolve()), { once: true })
  })
}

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

const SOURCE_TEXT: Record<string, string> = { github: 'GitHub', gitlab: 'GitLab', bitbucket: 'Bitbucket', cli: 'the CLI', api: 'the API' }

type Labels = { status: 'loading' } | { status: 'done'; counts: [TitleLabel, number][]; titled: number; byAi: number; unsorted: number; aiFailed: boolean }

/**
 * Sorts deploy titles: rules first, the model only for titles the rules can't place. It waits until every site is read
 * (`ready`), so streaming sites don't fire a request each, and it remembers every label it was given, so a later
 * failed request can never undo good results.
 */
function useLabels(deploys: readonly Deploy[], ready: boolean): Labels {
  const titles = useMemo(() => deploys.map((d) => cleanTitle(d.title || d.commit_message || null)).filter((t): t is string => t !== null), [deploys])
  const known = useRef(new Map<string, TitleLabel>())
  const [labels, setLabels] = useState<Labels>({ status: 'loading' })
  useEffect(() => {
    if (!ready) return
    const controller = new AbortController()
    const pre = titles.map((t) => preClassify(t))
    const finish = (aiFailed: boolean): void => {
      const counts = new Map<TitleLabel, number>()
      let unsorted = 0
      let byAi = 0
      titles.forEach((t, i) => {
        const l = pre[i] ?? known.current.get(t)
        if (!l) unsorted += 1
        else if (!pre[i]) byAi += 1
        counts.set(l ?? 'other', (counts.get(l ?? 'other') ?? 0) + 1)
      })
      const sorted = [...counts.entries()].sort((a, b) => Number(a[0] === 'other') - Number(b[0] === 'other') || b[1] - a[1])
      if (!controller.signal.aborted) setLabels({ status: 'done', counts: sorted, titled: titles.length, byAi, unsorted, aiFailed })
    }
    const unknown = titlesToAsk(titles, pre, known.current, MAX_AI_TITLES)
    if (unknown.length === 0) {
      finish(false)
      return () => controller.abort()
    }
    const ask = async (): Promise<boolean> => {
      let allAnswered = true
      const parts: string[][] = []
      for (let i = 0; i < unknown.length; i += AI_BATCH) parts.push(unknown.slice(i, i + AI_BATCH))
      let next = 0
      // A few requests at a time: a heavy account's titles arrive in seconds, well inside the endpoint's rate limit.
      const lane = async (): Promise<void> => {
        for (let k = next++; k < parts.length && !controller.signal.aborted; k = next++) {
          const part = parts[k]
          let r = await callApi('/api/classify', classifyResponse, { titles: part }, undefined, controller.signal)
          for (let retry = 0; !r.ok && r.status === 429 && retry < RATE_LIMIT_RETRIES && !controller.signal.aborted; retry++) {
            await pause(RATE_LIMIT_WAIT_MS, controller.signal)
            r = await callApi('/api/classify', classifyResponse, { titles: part }, undefined, controller.signal)
          }
          if (!r.ok || r.data.labels.length !== part.length) {
            allAnswered = false
            continue
          }
          part.forEach((t, j) => {
            const l = r.data.labels[j]
            if (l) known.current.set(t, l)
            else allAnswered = false
          })
        }
      }
      await Promise.all(Array.from({ length: Math.min(AI_LANES, parts.length) }, lane))
      return !controller.signal.aborted && allAnswered
    }
    void ask().then((allAnswered) => finish(!allAnswered))
    return () => controller.abort()
  }, [titles, ready])
  return labels
}

function hours(seconds: number): string {
  if (seconds < 60) return plural(seconds, 'second')
  if (seconds < 3600) return plural(Math.round(seconds / 60), 'minute')
  return plural(Math.round(seconds / 360) / 10, 'hour')
}

interface ShippedProps {
  deploys: readonly Deploy[]
  summary: YearSummary
  /** True once every site is read; titles are sorted then, once. */
  complete: boolean
}

export function Shipped({ deploys, summary, complete }: ShippedProps) {
  const labels = useLabels(deploys, complete)
  // Deploys with no recorded source say nothing about how they were made, so they stay out of the line.
  const known = summary.sources.filter((s) => s.source !== 'unknown')
  const max = labels.status === 'done' ? Math.max(1, ...labels.counts.map(([, n]) => n)) : 1

  return (
    <Chapter id="shipped" title={`${plural(summary.total, 'deploy')}, ${summary.production.toLocaleString('en-GB')} of them to production.`}>
      <div className="mt-10 grid grid-cols-1 gap-x-6 gap-y-12 md:grid-cols-12">
        <div className="space-y-8 md:col-span-5">
          {summary.busiestMonth && (
            <p className="entry">
              {summary.busiestMonth.count === summary.total
                ? `All of them landed in ${monthName(summary.busiestMonth.month)}.`
                : `${monthName(summary.busiestMonth.month)} was the busiest month, with ${plural(summary.busiestMonth.count, 'deploy')}.`}
            </p>
          )}
          {summary.buildSeconds !== null && summary.buildSeconds > 0 && <p className="measure">Netlify spent {hours(summary.buildSeconds)} building them.</p>}
          {summary.agentDeploys > 0 && <p className="measure">Netlify Agent Runners made {plural(summary.agentDeploys, 'deploy')} of them for you.</p>}
          {known.length > 0 && (
            <p className="text-cap text-cinis">
              Triggered from {known.map((s) => `${SOURCE_TEXT[s.source] ?? s.source} (${s.count.toLocaleString('en-GB')})`).join(', ')}.
            </p>
          )}
        </div>

        <div className="md:col-span-6 md:col-start-7">
          <h3 className="text-body font-semibold">By what the deploy said it did</h3>
          {labels.status === 'loading' && (
            <p className="mt-4 text-cinis" role="status">
              {complete ? 'Sorting deploy titles by what they say they did…' : 'Titles are sorted once every site has been read.'}
            </p>
          )}
          {labels.status === 'done' && labels.titled === 0 && (
            <p className="mt-4 measure text-cinis">
              None of this year’s deploys carried a title or commit message, so there’s nothing to sort. Deploys from Git usually do.
            </p>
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
                From {plural(labels.titled, 'titled deploy')}.
                {labels.unsorted > 0
                  ? ` ${plural(labels.unsorted, 'deploy')} ${labels.unsorted === 1 ? 'wasn’t' : 'weren’t'} sorted (${labels.aiFailed ? 'the AI didn’t answer this time' : `the AI is asked about the ${MAX_AI_TITLES.toLocaleString('en-GB')} most common titles`}) and ${labels.unsorted === 1 ? 'is' : 'are'} counted as Other.`
                  : ''}{' '}
                {labels.titled - labels.byAi - labels.unsorted > 0 ? 'Common patterns are sorted by rules' : 'None matched the built-in rules'}
                {labels.byAi > 0 ? (
                  <>
                    ; {plural(labels.byAi, 'deploy')} {labels.titled - labels.byAi - labels.unsorted > 0 ? 'by AI' : 'were sorted by AI'}.{' '}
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

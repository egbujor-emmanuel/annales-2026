import { useMemo, useRef, useState } from 'react'
import { monthName, plural } from '../../lib/chronicle'
import { calendarView, type DayCell, type DayRun } from '../../lib/story'
import { gsap, useGSAP, useReducedMotion } from '../../motion'

interface CalendarProps {
  days: readonly DayCell[]
  run: DayRun | null
  busiestMonth: number | null
  /** First day (ISO date) Netlify still keeps, when it no longer keeps the whole year; months before it are unknown, not empty. */
  recordFrom?: string | null
}

/** Four shades for days with deploys, split at the quartiles of this year's busy days. */
/** A month's name, with the day the kept record starts when that day falls inside the month. */
export function monthLabel(m: number, cells: readonly DayCell[], recordFrom: string | null): string {
  if (!recordFrom || cells.length === 0) return monthName(m)
  const straddles = cells[0].date < recordFrom && recordFrom <= cells[cells.length - 1].date
  return straddles ? `${monthName(m)} (from ${Number(recordFrom.slice(8))} ${monthName(m)})` : monthName(m)
}

export function levelsFor(days: readonly DayCell[]): (count: number) => 0 | 1 | 2 | 3 | 4 {
  const busy = days
    .map((d) => d.deploys)
    .filter((n) => n > 0)
    .sort((a, b) => a - b)
  if (busy.length === 0) return () => 0
  const q = (f: number): number => busy[Math.min(busy.length - 1, Math.floor(f * busy.length))]
  const [q1, q2, q3] = [q(0.25), q(0.5), q(0.75)]
  return (n) => (n <= 0 ? 0 : n <= q1 ? 1 : n <= q2 ? 2 : n <= q3 ? 3 : 4)
}

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

const longDate = (iso: string): string => {
  const [, m, d] = iso.split('-').map(Number)
  return `${d} ${monthName(m - 1)}`
}

function tipText(c: DayCell): string {
  if (c.deploys === 0) return `${longDate(c.date)}: no deploys`
  return `${longDate(c.date)}: ${plural(c.deploys, 'deploy')}${c.failed > 0 ? `, ${c.failed} failed` : ''}`
}

export function Calendar({ days, run, busiestMonth, recordFrom = null }: CalendarProps) {
  const reduced = useReducedMotion()
  const root = useRef<HTMLDivElement>(null)
  const [tip, setTip] = useState<{ text: string; x: number; y: number } | null>(null)
  const level = useMemo(() => levelsFor(days), [days])
  const months = useMemo(() => Array.from({ length: 12 }, (_, m) => days.filter((d) => d.month === m)), [days])
  const view = useMemo(() => calendarView(days), [days])
  const inRun = (date: string): boolean => run !== null && run.length > 1 && date >= run.startDate && date <= run.endDate

  // One moment: the year's busy days ink in, in date order, when the calendar comes into view.
  // Deploys stream in site by site, so `days` changes while the film plays: before the moment
  // starts it is rebuilt with the new days; once it has started it never runs again, and a
  // later update reverts it, leaving every cell plainly visible rather than frozen mid-fade.
  const played = useRef(false)
  useGSAP(
    () => {
      if (reduced || played.current || !root.current) return
      const busy = root.current.querySelectorAll<HTMLElement>('.cal .cal-day[data-level]:not([data-level="0"])')
      if (busy.length === 0) return
      gsap.fromTo(
        busy,
        { opacity: 0, scale: 0.4 },
        {
          // Days before the kept record end faint, matching the legend, instead of the tween's full strength.
          opacity: (_i: number, el: HTMLElement) => (el.classList.contains('is-unkept') ? 0.4 : 1),
          scale: 1,
          duration: 0.35,
          ease: 'power2.out',
          stagger: { amount: Math.min(0.9, busy.length * 0.03) },
          onStart: () => {
            played.current = true
          },
          scrollTrigger: { trigger: root.current, start: 'top 75%', once: true },
        },
      )
    },
    { scope: root, dependencies: [days, reduced], revertOnUpdate: true },
  )

  const onOver = (e: React.PointerEvent<HTMLDivElement>): void => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-date]')
    if (!el) return setTip(null)
    const cell = days.find((d) => d.date === el.dataset.date)
    if (!cell) return setTip(null)
    const r = el.getBoundingClientRect()
    setTip({ text: tipText(cell), x: r.left + r.width / 2, y: r.top })
  }

  return (
    <div ref={root}>
      <div className={`cal${view.closeUp ? ' is-close' : ''}`} onPointerOver={onOver} onPointerLeave={() => setTip(null)} aria-hidden="true">
        {view.months.map((m) => {
          const cells = months[m]
          const lead = cells[0]?.weekday ?? 0
          return (
            <div key={m} className={`cal-month${busiestMonth === m ? ' is-busiest' : ''}`}>
              <p className="cal-month-name">{monthName(m)}</p>
              <div className="cal-days">
                {view.closeUp &&
                  WEEKDAYS.map((w, i) => (
                    <span key={`wd-${i}`} className="cal-wd">
                      {w}
                    </span>
                  ))}
                {Array.from({ length: lead }, (_, i) => (
                  <span key={`pad-${i}`} />
                ))}
                {cells.map((c) => (
                  <span
                    key={c.date}
                    data-date={c.date}
                    data-level={level(c.deploys)}
                    className={`cal-day${c.failed > 0 ? ' is-failed' : ''}${inRun(c.date) ? ' is-run' : ''}${recordFrom && c.date < recordFrom ? ' is-unkept' : ''}`}
                  >
                    {view.closeUp && (
                      <>
                        <span className="cal-num">{Number(c.date.slice(8))}</span>
                        {c.deploys > 0 && <span className="cal-count">{c.deploys}</span>}
                      </>
                    )}
                  </span>
                ))}
              </div>
            </div>
          )
        })}
      </div>
      {tip && (
        <div className="cal-tip" style={{ left: tip.x, top: tip.y }}>
          {tip.text}
        </div>
      )}
      {view.closeUp && (
        <p className="mt-6 text-cap text-cinis">
          Drawn close because every deploy {recordFrom ? 'Netlify still keeps' : 'this year'} landed in {view.months.map((m) => monthName(m)).join(' and ')}.
          The large number in a day is how many deploys it had; the small one is the date.
        </p>
      )}
      <div className="cal-legend mt-6" aria-hidden="true">
        <span className="flex items-center gap-[6px]">
          Fewer
          {[1, 2, 3, 4].map((l) => (
            <span key={l} className="cal-day" data-level={l} />
          ))}
          More deploys
        </span>
        <span className="flex items-center gap-[8px]">
          <span className="cal-day is-failed" data-level={0} /> A build failed that day
        </span>
        {recordFrom && (
          <span className="flex items-center gap-[8px]">
            <span className="cal-day is-unkept" data-level={2} /> Before Netlify’s kept record starts
          </span>
        )}
        {run && run.length > 1 && (
          <span className="flex items-center gap-[8px]">
            <span className="cal-day is-run" data-level={0} /> Your longest run
          </span>
        )}
      </div>
      {/* Tables ignore sr-only's 1px width, so the wrapper is what hides it. */}
      <div className="sr-only">
        <table>
          <caption>Deploys by month</caption>
          <thead>
            <tr>
              <th scope="col">Month</th>
              <th scope="col">Days with a deploy</th>
              <th scope="col">Deploys</th>
              <th scope="col">Failed builds</th>
            </tr>
          </thead>
          <tbody>
            {months.map((cells, m) => {
              const unknown = recordFrom !== null && cells.length > 0 && cells[cells.length - 1].date < recordFrom
              const kept = recordFrom ? cells.filter((c) => c.date >= recordFrom) : cells
              return (
                <tr key={m}>
                  <th scope="row">{monthLabel(m, cells, recordFrom)}</th>
                  <td>{unknown ? '—' : kept.filter((c) => c.deploys > 0).length}</td>
                  <td>{unknown ? '—' : kept.reduce((n, c) => n + c.deploys, 0)}</td>
                  <td>{unknown ? '—' : kept.reduce((n, c) => n + c.failed, 0)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

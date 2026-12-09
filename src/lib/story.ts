import { cleanTitle } from './chronicle'
import { isCancelled, isFailure } from './failures'
import type { Deploy } from './types'
import type { FailStreak } from './year'

const DAY_MS = 86_400_000

/** Local calendar day number (days since the epoch) for a timestamp, given the visitor's UTC offset in minutes. */
function localDay(iso: string, offsetMinutes: number): number {
  return Math.floor((Date.parse(iso) + offsetMinutes * 60_000) / DAY_MS)
}

/**
 * The deploy's local day, kept inside the year: a deploy late on 31 December UTC can fall on 1 January in the
 * visitor's zone (and the reverse). The counts use UTC years, so the day is clamped to the year's first or last day.
 */
function dayInYear(iso: string, year: number, offsetMinutes: number): number {
  const first = Date.UTC(year, 0, 1) / DAY_MS
  const last = Date.UTC(year + 1, 0, 1) / DAY_MS - 1
  return Math.min(last, Math.max(first, localDay(iso, offsetMinutes)))
}

/** Same filter as summarizeYear, so the calendar and the counts always agree. */
function inYear(d: Deploy, year: number): boolean {
  return new Date(d.created_at).getUTCFullYear() === year
}

export interface DayCell {
  /** ISO date, YYYY-MM-DD. */
  date: string
  /** Column: week of the year, Monday-first, 0-based. */
  week: number
  /** Row: 0 = Monday … 6 = Sunday. */
  weekday: number
  month: number
  deploys: number
  failed: number
}

/** Every day of the year as a cell, with that day's deploys and failed builds in the visitor's time zone. */
export function calendarYear(deploys: readonly Deploy[], year: number, offsetMinutes: number): DayCell[] {
  const first = Date.UTC(year, 0, 1) / DAY_MS
  const last = Date.UTC(year + 1, 0, 1) / DAY_MS
  const counts = new Map<number, { deploys: number; failed: number }>()
  for (const d of deploys) {
    if (!inYear(d, year)) continue
    const key = dayInYear(d.created_at, year, offsetMinutes)
    const c = counts.get(key) ?? { deploys: 0, failed: 0 }
    counts.set(key, { deploys: c.deploys + 1, failed: c.failed + (isFailure(d) ? 1 : 0) })
  }
  const lead = (new Date(first * DAY_MS).getUTCDay() + 6) % 7
  const cells: DayCell[] = []
  for (let day = first; day < last; day += 1) {
    const date = new Date(day * DAY_MS)
    const c = counts.get(day) ?? { deploys: 0, failed: 0 }
    cells.push({
      date: date.toISOString().slice(0, 10),
      week: Math.floor((day - first + lead) / 7),
      weekday: (date.getUTCDay() + 6) % 7,
      month: date.getUTCMonth(),
      deploys: c.deploys,
      failed: c.failed,
    })
  }
  return cells
}

export interface DayRun {
  length: number
  startDate: string
  endDate: string
}

/** The longest run of consecutive days with a deploy. Same rule as summarizeYear.longestDayStreak. */
export function longestRun(deploys: readonly Deploy[], year: number, offsetMinutes: number): DayRun | null {
  const days = [...new Set(deploys.filter((d) => inYear(d, year)).map((d) => dayInYear(d.created_at, year, offsetMinutes)))].sort((a, b) => a - b)
  if (days.length === 0) return null
  let best = { length: 1, end: days[0] }
  let current = 1
  for (let i = 1; i < days.length; i += 1) {
    current = days[i] - days[i - 1] === 1 ? current + 1 : 1
    if (current > best.length) best = { length: current, end: days[i] }
  }
  const iso = (day: number): string => new Date(day * DAY_MS).toISOString().slice(0, 10)
  return { length: best.length, startDate: iso(best.end - best.length + 1), endDate: iso(best.end) }
}

export interface BusiestDay {
  date: string
  deploys: number
  /** The day's deploy titles, first line only, oldest first, without repeats. */
  titles: string[]
}

/** The single day with the most deploys; the earliest wins a tie. */
export function busiestDay(deploys: readonly Deploy[], year: number, offsetMinutes: number): BusiestDay | null {
  const byDay = new Map<number, Deploy[]>()
  for (const d of deploys) {
    if (!inYear(d, year)) continue
    const key = dayInYear(d.created_at, year, offsetMinutes)
    const list = byDay.get(key)
    if (list) list.push(d)
    else byDay.set(key, [d])
  }
  let best: [number, Deploy[]] | null = null
  for (const entry of byDay) {
    if (!best || entry[1].length > best[1].length || (entry[1].length === best[1].length && entry[0] < best[0])) best = entry
  }
  if (!best) return null
  const titles = [...best[1]]
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))
    .map((d) => cleanTitle(d.title ?? d.commit_message ?? null))
    .filter((t): t is string => t !== null)
  return { date: new Date(best[0] * DAY_MS).toISOString().slice(0, 10), deploys: best[1].length, titles: [...new Set(titles)] }
}

/** The deploy that ended the longest failed streak: the first build on that site to succeed after it. */
export function recoveryAfter(deploys: readonly Deploy[], streak: FailStreak | null): Deploy | null {
  if (!streak || !streak.endedWithSuccess) return null
  const after = Date.parse(streak.toIso)
  return (
    [...deploys]
      .filter((d) => d.site_id === streak.siteId && Date.parse(d.created_at) > after && !isCancelled(d) && d.state === 'ready' && !isFailure(d))
      .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))[0] ?? null
  )
}

export interface CalendarView {
  months: number[]
  /** True when the year fits in one or two adjacent months, so those are drawn large instead of eleven empty grids. */
  closeUp: boolean
}

/** Which months the calendar draws. */
export function calendarView(days: readonly DayCell[]): CalendarView {
  const busy = [...new Set(days.filter((c) => c.deploys > 0).map((c) => c.month))].sort((a, b) => a - b)
  if (busy.length > 0 && busy[busy.length - 1] - busy[0] <= 1) {
    return { months: Array.from({ length: busy[busy.length - 1] - busy[0] + 1 }, (_, i) => busy[0] + i), closeUp: true }
  }
  return { months: Array.from({ length: 12 }, (_, m) => m), closeUp: false }
}

/** The year's first deploy, cancelled ones skipped: where the story starts, photographed or not. */
export function firstDeploy(deploys: readonly Deploy[], year: number): Deploy | null {
  return (
    [...deploys].filter((d) => inYear(d, year) && !isCancelled(d)).sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))[0] ?? null
  )
}

/** The site whose own first and latest photographed versions close the film: the preferred site if it has two, else the site with the most. */
export function bookendSite(coats: readonly { siteId: string }[], preferredId: string | null): string | null {
  const counts = new Map<string, number>()
  for (const c of coats) counts.set(c.siteId, (counts.get(c.siteId) ?? 0) + 1)
  if (preferredId && (counts.get(preferredId) ?? 0) >= 2) return preferredId
  const [best] = [...counts.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  return best?.[0] ?? null
}

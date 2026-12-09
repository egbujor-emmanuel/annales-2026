import { isCancelled, isFailure } from './failures'
import type { Deploy } from './types'
import type { FailStreak } from './year'

const DAY_MS = 86_400_000

/** Local calendar day number (days since the epoch) for a timestamp, given the visitor's UTC offset in minutes. */
function localDay(iso: string, offsetMinutes: number): number {
  return Math.floor((Date.parse(iso) + offsetMinutes * 60_000) / DAY_MS)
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
    const key = localDay(d.created_at, offsetMinutes)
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
  const days = [...new Set(deploys.filter((d) => inYear(d, year)).map((d) => localDay(d.created_at, offsetMinutes)))].sort((a, b) => a - b)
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
    const key = localDay(d.created_at, offsetMinutes)
    byDay.set(key, [...(byDay.get(key) ?? []), d])
  }
  let best: [number, Deploy[]] | null = null
  for (const entry of byDay) {
    if (!best || entry[1].length > best[1].length || (entry[1].length === best[1].length && entry[0] < best[0])) best = entry
  }
  if (!best) return null
  const titles = [...best[1]]
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))
    .map((d) => (d.title ?? d.commit_message ?? '').split('\n')[0].trim())
    .filter(Boolean)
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

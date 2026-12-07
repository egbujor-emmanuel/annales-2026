import { isCancelled, isFailure } from './failures'
import type { Deploy } from './types'

const NIGHT_START_HOUR = 0
const NIGHT_END_HOUR = 5 // exclusive: 00:00–04:59 local
const DAY_MS = 86_400_000

export interface FailStreak {
  count: number
  siteId: string
  endedWithSuccess: boolean
  fromIso: string
  toIso: string
}

export interface YearSummary {
  year: number
  total: number
  production: number
  previews: number
  failed: number
  busiestMonth: { month: number; count: number } | null
  nightDeploys: number
  activeDays: number
  longestDayStreak: number
  longestFailStreak: FailStreak | null
  sitesByActivity: { siteId: string; count: number }[]
  /** Sum of live `deploy_time` (seconds); null when Netlify reported none. */
  buildSeconds: number | null
  /** Deploys made by Netlify Agent Runners. */
  agentDeploys: number
  /** How deploys were triggered (`deploy_source`), largest first. Unknown sources are counted as 'unknown'. */
  sources: { source: string; count: number }[]
}

/** Local wall-clock date for a timestamp, given the visitor's UTC offset in minutes (east positive). */
function localDate(iso: string, offsetMinutes: number): Date {
  return new Date(Date.parse(iso) + offsetMinutes * 60_000)
}

function inYear(d: Deploy, year: number): boolean {
  return new Date(d.created_at).getUTCFullYear() === year
}

function longestFailStreak(deploys: Deploy[]): FailStreak | null {
  const bySite = new Map<string, Deploy[]>()
  for (const d of deploys) bySite.set(d.site_id, [...(bySite.get(d.site_id) ?? []), d])

  let best: FailStreak | null = null
  for (const [siteId, list] of bySite) {
    const sorted = [...list].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))
    let run: Deploy[] = []
    const consider = (endedWithSuccess: boolean): void => {
      if (run.length === 0) return
      if (!best || run.length > best.count) {
        best = { count: run.length, siteId, endedWithSuccess, fromIso: run[0].created_at, toIso: run[run.length - 1].created_at }
      }
    }
    for (const d of sorted) {
      if (isCancelled(d)) continue
      if (isFailure(d)) {
        run = [...run, d]
      } else {
        consider(d.state === 'ready')
        run = []
      }
    }
    consider(false)
  }
  return best
}

function dayStreaks(dayKeys: number[]): number {
  const days = [...new Set(dayKeys)].sort((a, b) => a - b)
  let longest = 0
  let current = 0
  for (let i = 0; i < days.length; i += 1) {
    current = i > 0 && days[i] - days[i - 1] === 1 ? current + 1 : 1
    longest = Math.max(longest, current)
  }
  return longest
}

/** Deterministic year statistics. Empty years return nulls, never invented zeros for "best" values. */
export function summarizeYear(all: Deploy[], year: number, offsetMinutes: number): YearSummary {
  const deploys = all.filter((d) => inYear(d, year))
  const monthCounts = new Array<number>(12).fill(0)
  const siteCounts = new Map<string, number>()
  const dayKeys: number[] = []
  let night = 0
  let buildSeconds: number | null = null
  let agentDeploys = 0
  const sourceCounts = new Map<string, number>()

  for (const d of deploys) {
    const local = localDate(d.created_at, offsetMinutes)
    monthCounts[local.getUTCMonth()] += 1
    const hour = local.getUTCHours()
    if (hour >= NIGHT_START_HOUR && hour < NIGHT_END_HOUR) night += 1
    dayKeys.push(Math.floor(local.getTime() / DAY_MS))
    siteCounts.set(d.site_id, (siteCounts.get(d.site_id) ?? 0) + 1)
    if (Number.isInteger(d.deploy_time) && (d.deploy_time as number) >= 0) buildSeconds = (buildSeconds ?? 0) + (d.deploy_time as number)
    if (d.agent_runner_id) agentDeploys += 1
    const source = d.deploy_source || 'unknown'
    sourceCounts.set(source, (sourceCounts.get(source) ?? 0) + 1)
  }

  const maxCount = Math.max(0, ...monthCounts)
  const busiestMonth = maxCount === 0 ? null : { month: monthCounts.indexOf(maxCount), count: maxCount }

  return {
    year,
    total: deploys.length,
    production: deploys.filter((d) => d.context === 'production').length,
    previews: deploys.filter((d) => d.context === 'deploy-preview' || d.context === 'branch-deploy').length,
    failed: deploys.filter(isFailure).length,
    busiestMonth,
    nightDeploys: night,
    activeDays: new Set(dayKeys).size,
    longestDayStreak: dayStreaks(dayKeys),
    longestFailStreak: longestFailStreak(deploys),
    sitesByActivity: [...siteCounts.entries()]
      .map(([siteId, count]) => ({ siteId, count }))
      .sort((a, b) => b.count - a.count || a.siteId.localeCompare(b.siteId)),
    buildSeconds,
    agentDeploys,
    sources: [...sourceCounts.entries()].map(([source, count]) => ({ source, count })).sort((a, b) => b.count - a.count || a.source.localeCompare(b.source)),
  }
}

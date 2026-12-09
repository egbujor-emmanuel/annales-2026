import { isFailure } from './failures'
import type { Deploy } from './types'

export interface Coat {
  id: string
  siteId: string
  createdAt: string
  title: string | null
  state: string
  context: string
  screenshot: string
  permalink: string | null
}

/** Oldest-first coats for the board: deploys that rendered (have a screenshot) and didn't fail. */
/** Netlify supplies these links; render them only if they're plain https. */
export function httpsOnly(u: string | null | undefined): string | null {
  if (!u) return null
  try {
    return new URL(u).protocol === 'https:' ? u : null
  } catch {
    return null
  }
}

export function coatsFrom(deploys: readonly Deploy[], opts: { productionOnly: boolean }): Coat[] {
  return deploys
    .filter((d) => d.screenshot_url && !isFailure(d) && d.state === 'ready' && (!opts.productionOnly || d.context === 'production'))
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))
    .map((d) => ({
      id: d.id,
      siteId: d.site_id,
      createdAt: d.created_at,
      title: d.title || d.commit_message || null,
      state: d.state,
      context: d.context,
      screenshot: d.screenshot_url as string,
      permalink: httpsOnly(d.links?.permalink ?? d.deploy_ssl_url),
    }))
}

/**
 * Evenly thins a long list to at most `max` items, always keeping the first and last and any index in `keep`
 * (redesign moments), so a 900-deploy year plays in seconds without losing its turning points.
 */
export function sample<T>(items: readonly T[], max: number, keep: ReadonlySet<number> = new Set()): T[] {
  if (items.length <= max) return [...items]
  const picked = new Set<number>([0, items.length - 1, ...[...keep].filter((i) => i >= 0 && i < items.length)])
  const step = (items.length - 1) / (max - 1)
  for (let k = 0; picked.size < max && k < max; k += 1) picked.add(Math.round(k * step))
  return [...picked].sort((a, b) => a - b).slice(0, Math.max(max, picked.size)).map((i) => items[i])
}

/** Position of a timestamp in its year, 0..1, for the ruler. */
export function yearFraction(iso: string, year: number): number {
  const start = Date.UTC(year, 0, 1)
  const end = Date.UTC(year + 1, 0, 1)
  return Math.min(1, Math.max(0, (Date.parse(iso) - start) / (end - start)))
}

const DAY = 86_400_000
const ZOOM_BELOW_DAYS = 45

export interface Domain {
  start: number
  end: number
  unit: 'month' | 'day'
}

/**
 * The span the ruler shows: the whole year, or, when every deploy falls within 45 days,
 * just those days (whole days, at least a week), so a young history isn't squeezed into one sliver.
 */
export function rulerDomain(isoList: readonly string[], year: number): Domain {
  const yearStart = Date.UTC(year, 0, 1)
  const yearEnd = Date.UTC(year + 1, 0, 1)
  const times = isoList.map((iso) => Date.parse(iso)).filter((t) => t >= yearStart && t < yearEnd)
  if (times.length === 0) return { start: yearStart, end: yearEnd, unit: 'month' }
  const first = Math.floor(Math.min(...times) / DAY) * DAY
  const last = Math.floor(Math.max(...times) / DAY) * DAY + DAY
  if (last - first >= ZOOM_BELOW_DAYS * DAY) return { start: yearStart, end: yearEnd, unit: 'month' }
  const minSpan = 7 * DAY
  return { start: Math.max(yearStart, last - Math.max(minSpan, last - first)), end: last, unit: 'day' }
}

export function fractionIn(iso: string, d: Domain): number {
  return Math.min(1, Math.max(0, (Date.parse(iso) - d.start) / (d.end - d.start)))
}

/** Axis labels as [fraction, label] pairs: month starts, or up to `maxDays` evenly spaced day starts. */
export function axisLabels(d: Domain, monthLabel: (m: number) => string, maxDays = 8): [number, string][] {
  if (d.unit === 'month') {
    const year = new Date(d.start).getUTCFullYear()
    return Array.from({ length: 12 }, (_, m) => [(Date.UTC(year, m, 1) - d.start) / (d.end - d.start), monthLabel(m)])
  }
  const days = Math.round((d.end - d.start) / DAY)
  const step = Math.max(1, Math.ceil(days / maxDays))
  const out: [number, string][] = []
  for (let i = 0; i < days; i += step) {
    const t = d.start + i * DAY
    const date = new Date(t)
    out.push([(t - d.start) / (d.end - d.start), `${date.getUTCDate()} ${monthLabel(date.getUTCMonth())}`])
  }
  return out
}

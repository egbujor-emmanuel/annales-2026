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
export function coatsFrom(deploys: readonly Deploy[], opts: { productionOnly: boolean }): Coat[] {
  return deploys
    .filter((d) => d.screenshot_url && !isFailure(d) && d.state === 'ready' && (!opts.productionOnly || d.context === 'production'))
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))
    .map((d) => ({
      id: d.id,
      siteId: d.site_id,
      createdAt: d.created_at,
      title: d.title,
      state: d.state,
      context: d.context,
      screenshot: d.screenshot_url as string,
      permalink: d.deploy_ssl_url,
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

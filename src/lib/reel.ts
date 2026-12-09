import { isFailure } from './failures'
import { httpsOnly } from './timeline'
import type { Deploy, Site } from './types'

/** One frame of the baked public reel (scripts/bake-public-year.mjs). */
export interface PublicFrame {
  site: string
  month: number
  deployId: string
  createdAt: string
  title: string | null
  branch: string | null
  commitUrl: string | null
  permalink: string
  /** Ready production deploys of this site in the year that Netlify's public record still holds. */
  productionDeploys: number
  /** The first day (UTC) of the year that record holds; older deploys were deleted under the site's retention period. */
  since?: string | null
  /** Ready production deploys per UTC day, for comparing like with like. */
  days?: Partial<Record<string, number>>
  image: string
}

export interface PublicYear {
  year: number
  readAt: string
  source: string
  frames: PublicFrame[]
}

/** A frame from the signed-in visitor's own account. */
export interface OwnFrame {
  id: string
  siteName: string
  createdAt: string
  title: string | null
  context: string
  image: string
  permalink: string | null
}

/** At most `max` items, oldest first, spread evenly across the whole span rather than bunched at the end. */
export function spreadEvenly<T extends { createdAt: string }>(items: readonly T[], max: number): T[] {
  const sorted = [...items].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
  if (sorted.length <= max) return sorted
  if (max <= 1) return sorted.slice(-1)
  const step = (sorted.length - 1) / (max - 1)
  return Array.from({ length: max }, (_, i) => sorted[Math.round(i * step)])
}

/** Every deploy in the visitor's sites that Netlify photographed and that built, as reel frames. */
export function ownFramesFrom(siteYears: readonly { site: Site; deploys: readonly Deploy[] }[], max: number): OwnFrame[] {
  const frames: OwnFrame[] = []
  for (const { site, deploys } of siteYears) {
    for (const d of deploys) {
      if (!d.screenshot_url || d.state !== 'ready' || isFailure(d)) continue
      frames.push({
        id: d.id,
        siteName: site.name,
        createdAt: d.created_at,
        title: d.title,
        context: d.context,
        image: d.screenshot_url,
        permalink: httpsOnly(d.links?.permalink ?? d.deploy_ssl_url),
      })
    }
  }
  return spreadEvenly(frames, max)
}

/** The line that says what shipped: for a GitHub merge commit, the pull request's own title on a later line. */
export function commitHeadline(title: string | null): string | null {
  const lines = (title ?? '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
  if (lines.length === 0) return null
  if (/^Merge pull request #\d+/.test(lines[0]) && lines[1]) return lines[1]
  return lines[0]
}

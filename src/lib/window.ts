/**
 * How much of the year Netlify still holds. Netlify deletes deploys after each site's retention period
 * (`deploy_retention_in_days` on the site object), keeping only the published deploy and the latest deploy of each
 * branch. A film built from the API can only cover that window, so it says where the window starts.
 */
const DAY_MS = 86_400_000

export interface RecordWindow {
  /** First day (UTC, ISO date) the record is complete from. */
  from: string
  /** The retention period it comes from, or null when Netlify didn't report one. */
  days: number | null
  /**
   * True when nothing from the year can have been deleted: the window reaches back to 1 January, or every site
   * was created inside it, so there was nothing older to delete.
   */
  wholeYear: boolean
}

/** The retention most of these sites use; ties go to the longer period. */
function commonRetention(sites: readonly { deploy_retention_in_days?: number | null }[]): number | null {
  const counts = new Map<number, number>()
  for (const s of sites) {
    const d = s.deploy_retention_in_days
    if (typeof d === 'number' && Number.isInteger(d) && d > 0) counts.set(d, (counts.get(d) ?? 0) + 1)
  }
  const [best] = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])
  return best?.[0] ?? null
}

type WindowSite = { deploy_retention_in_days?: number | null; created_at?: string | null }

export function recordWindow(sites: readonly WindowSite[], year: number, now: number): RecordWindow {
  const yearStart = Date.UTC(year, 0, 1)
  const days = commonRetention(sites)
  if (days === null) return { from: isoDate(yearStart), days: null, wholeYear: true }
  const today = Math.floor(now / DAY_MS) * DAY_MS
  const from = Math.max(yearStart, today - days * DAY_MS)
  const created = sites.map((s) => Date.parse(s.created_at ?? ''))
  const allNewer = created.length > 0 && created.every((c) => Number.isFinite(c) && c >= from)
  return { from: isoDate(from), days, wholeYear: from <= yearStart || allNewer }
}

export function isoDate(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10)
}

/** A public reference site: production deploys per UTC day, and the first day its public record holds. */
export interface ReferenceSite {
  site: string
  since: string
  days: Readonly<Record<string, number>>
}

export interface ReferenceComparison {
  from: string
  to: string
  mine: number
  /** Sites whose public record reaches back to `from`, with their deploys over the same days. */
  sites: { site: string; count: number }[]
  /** Sites left out because their public record starts later. */
  leftOut: number
}

const MIN_REFERENCE_SITES = 8
/**
 * How far back a reference site's kept record is dense enough to count. Netlify thins older deploys out over time, so
 * a site's oldest kept deploy is not where its complete record begins; every reference site was dense over this span
 * when the counts were read (scripts/public-counts.mjs).
 */
export const REFERENCE_DENSE_DAYS = 90

/**
 * Compares like with like: the visitor's production deploys and the reference sites' over the same days. The span
 * starts where the visitor's record starts, or later if needed so that at least MIN_REFERENCE_SITES sites have a
 * record that far back, and never earlier than REFERENCE_DENSE_DAYS before the counts were read; it ends on that day.
 */
export function compareWithReference(
  myProductionDates: readonly string[],
  windowFrom: string,
  refs: readonly ReferenceSite[],
  readOn: string,
): ReferenceComparison | null {
  const valid = refs.filter((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.since))
  if (valid.length === 0) return null
  const sinces = valid.map((r) => r.since).sort()
  const enough = sinces[Math.min(MIN_REFERENCE_SITES, sinces.length) - 1]
  const denseFrom = new Date(Date.parse(`${readOn}T00:00:00Z`) - (REFERENCE_DENSE_DAYS - 1) * 86_400_000).toISOString().slice(0, 10)
  const from = [windowFrom, enough, denseFrom].sort()[2]
  if (from > readOn) return null
  const eligible = valid.filter((r) => r.since <= from)
  const within = (day: string): boolean => day >= from && day <= readOn
  const sites = eligible
    .map((r) => ({ site: r.site, count: Object.entries(r.days).reduce((n, [day, c]) => (within(day) && Number.isInteger(c) && c > 0 ? n + c : n), 0) }))
    .sort((a, b) => a.count - b.count || a.site.localeCompare(b.site))
  const mine = myProductionDates.filter((d) => within(d.slice(0, 10))).length
  return { from, to: readOn, mine, sites, leftOut: valid.length - eligible.length }
}

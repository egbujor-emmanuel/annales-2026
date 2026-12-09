export const MIN_COHORT = 20
const MAX_SHOWN = 99

export type PercentileResult =
  | { kind: 'percentile'; value: number; n: number }
  /** Below the threshold a percentile would be noise, so the result is a plain standing: how many others are below and above. */
  | { kind: 'too_few'; n: number; needed: number; below: number; above: number }

/** Share of the cohort strictly below `value`, as a whole percent. Refuses below MIN_COHORT. */
export function percentileRank(value: number, cohort: readonly number[]): PercentileResult {
  const n = cohort.length
  const below = cohort.filter((v) => v < value).length
  if (n < MIN_COHORT) return { kind: 'too_few', n, needed: MIN_COHORT, below, above: cohort.filter((v) => v > value).length }
  return { kind: 'percentile', value: Math.min(MAX_SHOWN, Math.floor((below / n) * 100)), n }
}

/** Same rule as percentileRank, from counts the database already aggregated. */
export function percentileFromCounts(below: number, n: number, above = 0): PercentileResult {
  if (n < MIN_COHORT) return { kind: 'too_few', n, needed: MIN_COHORT, below, above }
  return { kind: 'percentile', value: Math.min(MAX_SHOWN, Math.floor((below / n) * 100)), n }
}

export interface PublicStanding {
  /** How many of the reference sites the visitor made more production deploys than. */
  below: number
  n: number
  busiest: { site: string; count: number }
  quietest: { site: string; count: number }
}

/**
 * The visitor's production deploys against public open-source sites' real counts for the same year. It's a
 * reference for scale, labelled as those sites; it never mixes into the builder cohort.
 */
export function publicStanding(production: number, sites: readonly { site: string; productionDeploys: number }[]): PublicStanding | null {
  const valid = sites.filter((s) => Number.isInteger(s.productionDeploys) && s.productionDeploys >= 0)
  if (valid.length === 0) return null
  const sorted = [...valid].sort((a, b) => a.productionDeploys - b.productionDeploys || a.site.localeCompare(b.site))
  const pick = (s: (typeof sorted)[number]): { site: string; count: number } => ({ site: s.site, count: s.productionDeploys })
  return {
    below: valid.filter((s) => s.productionDeploys < production).length,
    n: valid.length,
    busiest: pick(sorted[sorted.length - 1]),
    quietest: pick(sorted[0]),
  }
}

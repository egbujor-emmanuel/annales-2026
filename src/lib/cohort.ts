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

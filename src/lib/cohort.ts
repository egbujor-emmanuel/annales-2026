export const MIN_COHORT = 20
const MAX_SHOWN = 99

export type PercentileResult =
  | { kind: 'percentile'; value: number; n: number }
  | { kind: 'too_few'; n: number; needed: number }

/** Share of the cohort strictly below `value`, as a whole percent. Refuses below MIN_COHORT. */
export function percentileRank(value: number, cohort: readonly number[]): PercentileResult {
  const n = cohort.length
  if (n < MIN_COHORT) return { kind: 'too_few', n, needed: MIN_COHORT }
  const below = cohort.filter((v) => v < value).length
  return { kind: 'percentile', value: Math.min(MAX_SHOWN, Math.floor((below / n) * 100)), n }
}

/** Same rule as percentileRank, from counts the database already aggregated. */
export function percentileFromCounts(below: number, n: number): PercentileResult {
  if (n < MIN_COHORT) return { kind: 'too_few', n, needed: MIN_COHORT }
  return { kind: 'percentile', value: Math.min(MAX_SHOWN, Math.floor((below / n) * 100)), n }
}

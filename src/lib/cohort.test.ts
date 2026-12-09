import { describe, expect, it } from 'vitest'
import { MIN_COHORT, percentileRank } from './cohort'

describe('percentileRank', () => {
  const values = Array.from({ length: 40 }, (_, i) => i + 1) // 1..40

  it('returns the share of the cohort strictly below the value, as a whole percent', () => {
    expect(percentileRank(31, values)).toEqual({ kind: 'percentile', value: 75, n: 40 })
  })

  it('caps at 99 and floors at 0', () => {
    expect(percentileRank(1000, values)).toMatchObject({ value: 99 })
    expect(percentileRank(0, values)).toMatchObject({ value: 0 })
  })

  it('refuses a percentile below the minimum cohort size', () => {
    expect(percentileRank(3, [1, 2, 3])).toEqual({ kind: 'too_few', n: 3, needed: MIN_COHORT, below: 2, above: 0 })
  })
})

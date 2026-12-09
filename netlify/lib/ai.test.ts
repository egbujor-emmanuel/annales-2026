import { describe, expect, it } from 'vitest'
import { alignLabels } from './ai'

describe('alignLabels', () => {
  it('lines answers up by number, whatever order they come back in', () => {
    expect(alignLabels(3, [{ n: 2, label: 'fix' }, { n: 0, label: 'feature' }, { n: 1, label: 'chore' }])).toEqual(['feature', 'chore', 'fix'])
  })

  it('leaves only the titles the model skipped as null, instead of throwing the batch away', () => {
    expect(alignLabels(4, [{ n: 0, label: 'fix' }, { n: 3, label: 'content' }])).toEqual(['fix', null, null, 'content'])
  })

  it('ignores numbers that are out of range, repeated or not whole', () => {
    expect(alignLabels(2, [{ n: 0, label: 'fix' }, { n: 0, label: 'chore' }, { n: 5, label: 'merge' }, { n: 1.5, label: 'revert' }, { n: -1, label: 'other' }])).toEqual(['fix', null])
  })
})

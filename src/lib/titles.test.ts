import { describe, expect, it } from 'vitest'
import { preClassify, titlesToAsk } from './titles'

describe('preClassify', () => {
  it.each([
    ['feat: add pricing page', 'feature'],
    ['feat(auth): magic links', 'feature'],
    ['fix: broken nav on mobile', 'fix'],
    ['hotfix — checkout 500', 'fix'],
    ['docs: update README', 'content'],
    ['chore: tidy scripts', 'chore'],
    ['Bump vite from 5.0.0 to 5.1.0', 'dependency'],
    ['chore(deps): update dependency react to v19', 'dependency'],
    ['Revert "feat: add pricing page"', 'revert'],
    ['Merge pull request #12 from me/branch', 'merge'],
  ])('labels %s as %s', (title, label) => {
    expect(preClassify(title)).toBe(label)
  })

  it('returns null for titles that need the model', () => {
    expect(preClassify('Made the homepage feel calmer')).toBeNull()
    expect(preClassify(null)).toBeNull()
    expect(preClassify('   ')).toBeNull()
  })
})

describe('titlesToAsk', () => {
  it('asks about the most frequent unsorted titles first, skipping rule-labelled and known ones', () => {
    const titles = ['Tweak A', 'Tweak B', 'Tweak B', 'fix: x', 'Tweak C', 'Tweak C', 'Tweak C', 'Known one']
    const pre = titles.map((t) => (t.startsWith('fix:') ? ('fix' as const) : null))
    const known = new Map([['Known one', 'content' as const]])
    expect(titlesToAsk(titles, pre, known, 2)).toEqual(['Tweak C', 'Tweak B'])
    expect(titlesToAsk(titles, pre, known, 10)).toEqual(['Tweak C', 'Tweak B', 'Tweak A'])
  })
})

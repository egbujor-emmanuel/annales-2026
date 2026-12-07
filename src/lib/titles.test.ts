import { describe, expect, it } from 'vitest'
import { preClassify } from './titles'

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

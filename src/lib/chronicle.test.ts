import { describe, expect, it } from 'vitest'
import { cleanTitle, cohortLine, referenceLine, dayMonth, entryFor, monthName, plural, shortMonth } from './chronicle'

describe('chronicle', () => {
  it('dates in the visitor’s local calendar', () => {
    expect(dayMonth('2026-03-14T23:30:00Z', 0)).toBe('14 March')
    expect(dayMonth('2026-03-14T23:30:00Z', 60)).toBe('15 March')
    expect(monthName(11)).toBe('December')
    expect(shortMonth(0)).toBe('Jan')
    expect(monthName(12)).toBe('—')
  })

  it('writes entries in the chronicle voice, never inventing a title', () => {
    expect(entryFor({ createdAt: '2026-03-14T10:00:00Z', title: 'New pricing page\n\nbody', state: 'ready', context: 'production' }, 0)).toBe(
      'On 14 March you shipped “New pricing page”.',
    )
    expect(entryFor({ createdAt: '2026-03-14T10:00:00Z', title: null, state: 'ready', context: 'deploy-preview' }, 0)).toBe(
      'On 14 March you previewed a new version.',
    )
    expect(entryFor({ createdAt: '2026-03-14T10:00:00Z', title: 'x', state: 'error', context: 'production' }, 0)).toBe('On 14 March “x” failed to build.')
    expect(entryFor({ createdAt: '2026-03-14T10:00:00Z', title: '  ', state: 'error', context: 'production' }, 0)).toBe('On 14 March a build failed.')
    expect(entryFor({ createdAt: '2026-12-09T10:00:00Z', title: null, state: 'ready', context: 'deploy-preview' }, 0, 'we')).toBe(
      'On 9 December we previewed a new version.',
    )
  })

  it('caps long titles and pluralises', () => {
    expect(cleanTitle('a'.repeat(120))).toHaveLength(90)
    expect(plural(1, 'deploy')).toBe('1 deploy')
    expect(plural(1412, 'deploy')).toBe('1,412 deploys')
  })

  it('shows n with every cohort comparison', () => {
    expect(cohortLine({ kind: 'percentile', value: 71, n: 143 })).toBe('ahead of 71% of 143 builders')
    expect(cohortLine({ kind: 'too_few', n: 1, needed: 20, below: 0, above: 0 })).toMatch(/first builder/)
    expect(cohortLine({ kind: 'too_few', n: 4, needed: 20, below: 2, above: 1 })).toBe('more than 2 of the 3 other builders so far, fewer than 1')
    expect(cohortLine({ kind: 'too_few', n: 3, needed: 20, below: 0, above: 0 })).toBe('level with all 2 other builders so far')
    expect(cohortLine({ kind: 'too_few', n: 2, needed: 20, below: 1, above: 0 })).toBe('more than the one other builder so far')
  })
})

describe('referenceLine', () => {
  const sites = [
    { site: 'babeljs.io', count: 9 },
    { site: 'vite.dev', count: 60 },
    { site: 'prometheus.io', count: 900 },
  ]
  const c = { from: '2026-09-10', to: '2026-12-08', sites, leftOut: 0 }
  it('names the span both sides are counted over, and never says "more than 0"', () => {
    expect(referenceLine({ ...c, mine: 1 })).toBe(
      'For scale: from 10 September to 8 December you made 1 production deploy that went live. Over the same days, none of the 3 public open-source sites on the start page had fewer; their kept records show between 9 (babeljs.io) and 900 (prometheus.io).',
    )
  })
  it('names the share in the middle and "all" at the top', () => {
    expect(referenceLine({ ...c, mine: 61 })).toMatch(
      /you made 61 production deploys that went live, more than 2 of the 3 public open-source sites on the start page over the same days\. Their kept records show/,
    )
    expect(referenceLine({ ...c, mine: 5000 })).toMatch(/more than all 3 public open-source sites on the start page over the same days\./)
  })
  it('says why sites are left out', () => {
    expect(referenceLine({ ...c, mine: 1, leftOut: 1 })).toMatch(/ The other one is left out because Netlify’s kept record of it starts later\.$/)
  })
  it('says nothing without sites to compare with', () => {
    expect(referenceLine({ ...c, mine: 1, sites: [] })).toBeNull()
  })
})

import { describe, expect, it } from 'vitest'
import { commitHeadline, ownFramesFrom, spreadEvenly, type PublicYear } from './reel'
import type { Deploy, Site } from './types'
import baked from '../../public/data/public-year.json'

const at = (iso: string) => ({ createdAt: iso })

const deploy = (over: Partial<Deploy>): Deploy => ({
  id: Math.random().toString(36).slice(2), site_id: 's', state: 'ready', context: 'production', created_at: '2026-03-01T00:00:00Z',
  published_at: null, title: null, error_message: null, screenshot_url: 'https://d33wubrfki0l68.cloudfront.net/x/s.webp', branch: null,
  commit_ref: null, framework: null, deploy_ssl_url: 'https://abc--site.netlify.app', ...over,
})

const site = (name: string): Site => ({
  id: name, name, url: null, ssl_url: null, screenshot_url: null, updated_at: '2026-12-01T00:00:00Z', created_at: '2025-01-01T00:00:00Z',
  account_slug: null, account_name: null,
})

describe('spreadEvenly', () => {
  it('returns everything oldest first when there are few items', () => {
    const out = spreadEvenly([at('2026-05-01'), at('2026-02-01'), at('2026-09-01')], 12)
    expect(out.map((x) => x.createdAt)).toEqual(['2026-02-01', '2026-05-01', '2026-09-01'])
  })

  it('keeps the first and the last and spreads the rest across the span', () => {
    const days = Array.from({ length: 100 }, (_, i) => at(new Date(Date.UTC(2026, 0, 1 + i * 3)).toISOString()))
    const out = spreadEvenly(days, 5)
    expect(out).toHaveLength(5)
    expect(out[0]).toBe(days[0])
    expect(out[4]).toBe(days[99])
    expect(new Set(out).size).toBe(5)
  })
})

describe('commitHeadline', () => {
  it('uses the pull request title of a merge commit', () => {
    expect(commitHeadline('Merge pull request #2236 from cert-manager/renovate/makefile-modules\n\nchore(deps): update makefile modules')).toBe(
      'chore(deps): update makefile modules',
    )
  })
  it('keeps the first line of an ordinary commit and drops trailers', () => {
    expect(commitHeadline('fix(deps): update deps (#22985)\n\nCo-authored-by: someone')).toBe('fix(deps): update deps (#22985)')
    expect(commitHeadline(null)).toBeNull()
    expect(commitHeadline('  \n ')).toBeNull()
  })
})

describe('ownFramesFrom', () => {
  it('keeps only photographed deploys that built, labelled with their site', () => {
    const frames = ownFramesFrom(
      [
        { site: site('shop'), deploys: [deploy({ id: 'ok', title: 'New checkout' }), deploy({ id: 'noshot', screenshot_url: null })] },
        { site: site('blog'), deploys: [deploy({ id: 'broke', state: 'error', error_message: 'Build script returned non-zero exit code: 2' })] },
      ],
      12,
    )
    expect(frames.map((f) => [f.id, f.siteName, f.title])).toEqual([['ok', 'shop', 'New checkout']])
  })
})

describe('the baked public reel', () => {
  const data: PublicYear = baked

  it('holds real production deploys of distinct public sites, in date order, inside the year', () => {
    expect(data.frames.length).toBeGreaterThanOrEqual(6)
    expect(new Set(data.frames.map((f) => f.site)).size).toBe(data.frames.length)
    const times = data.frames.map((f) => Date.parse(f.createdAt))
    expect([...times].sort((a, b) => a - b)).toEqual(times)
    for (const f of data.frames) {
      expect(f.createdAt.startsWith(String(data.year))).toBe(true)
      expect(f.permalink).toMatch(new RegExp(`^https://${f.deployId}--[a-z0-9-]+\\.netlify\\.app$`))
      expect(Number.isInteger(f.productionDeploys) && f.productionDeploys >= 1).toBe(true)
      expect(f.image).toMatch(/^\/reel\/[a-z0-9-]+\.webp$/)
    }
  })
})

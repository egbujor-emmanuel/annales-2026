import { describe, expect, it } from 'vitest'
import { summarizeYear } from './year'
import type { Deploy } from './types'

let n = 0
function d(partial: Partial<Deploy> & { created_at: string }): Deploy {
  n += 1
  return {
    id: `d${n}`,
    site_id: 's1',
    state: 'ready',
    context: 'production',
    published_at: null,
    title: null,
    error_message: null,
    screenshot_url: null,
    branch: 'main',
    commit_ref: null,
    framework: null,
    deploy_ssl_url: null,
    ...partial,
  }
}

const utc = 0

describe('summarizeYear', () => {
  it('counts only deploys inside the year', () => {
    const s = summarizeYear(
      [d({ created_at: '2025-12-31T23:00:00Z' }), d({ created_at: '2026-01-01T01:00:00Z' }), d({ created_at: '2027-01-01T00:00:01Z' })],
      2026,
      utc,
    )
    expect(s.total).toBe(1)
  })

  it('splits contexts and failures', () => {
    const s = summarizeYear(
      [
        d({ created_at: '2026-03-01T10:00:00Z', context: 'production' }),
        d({ created_at: '2026-03-02T10:00:00Z', context: 'deploy-preview' }),
        d({ created_at: '2026-03-03T10:00:00Z', context: 'branch-deploy' }),
        d({ created_at: '2026-03-04T10:00:00Z', state: 'error', error_message: 'Build script returned non-zero exit code: 2' }),
      ],
      2026,
      utc,
    )
    expect(s.production).toBe(2)
    expect(s.previews).toBe(2)
    expect(s.failed).toBe(1)
  })

  it('finds the busiest month', () => {
    const s = summarizeYear(
      [d({ created_at: '2026-02-01T10:00:00Z' }), d({ created_at: '2026-05-01T10:00:00Z' }), d({ created_at: '2026-05-09T10:00:00Z' })],
      2026,
      utc,
    )
    expect(s.busiestMonth).toEqual({ month: 4, count: 2 })
  })

  it('counts night deploys in the visitor timezone', () => {
    // 01:30 UTC is 02:30 in UTC+1 (night) and 20:30 the day before in UTC-5 (not night)
    const deploys = [d({ created_at: '2026-04-10T01:30:00Z' })]
    expect(summarizeYear(deploys, 2026, 60).nightDeploys).toBe(1)
    expect(summarizeYear(deploys, 2026, -300).nightDeploys).toBe(0)
  })

  it('finds the longest failure streak on one site and whether it ended in a success', () => {
    const s = summarizeYear(
      [
        d({ created_at: '2026-06-01T10:00:00Z', state: 'error' }),
        d({ created_at: '2026-06-01T11:00:00Z', state: 'error' }),
        d({ created_at: '2026-06-01T12:00:00Z', state: 'error' }),
        d({ created_at: '2026-06-01T13:00:00Z', state: 'ready' }),
        d({ created_at: '2026-07-01T10:00:00Z', state: 'error', site_id: 's2' }),
      ],
      2026,
      utc,
    )
    expect(s.longestFailStreak).toMatchObject({ count: 3, siteId: 's1', endedWithSuccess: true })
  })

  it('computes active days and the longest run of consecutive active days', () => {
    const s = summarizeYear(
      [
        d({ created_at: '2026-01-05T10:00:00Z' }),
        d({ created_at: '2026-01-06T10:00:00Z' }),
        d({ created_at: '2026-01-06T18:00:00Z' }),
        d({ created_at: '2026-01-07T10:00:00Z' }),
        d({ created_at: '2026-03-01T10:00:00Z' }),
      ],
      2026,
      utc,
    )
    expect(s.activeDays).toBe(4)
    expect(s.longestDayStreak).toBe(3)
  })

  it('ranks sites by deploy count', () => {
    const s = summarizeYear(
      [
        d({ created_at: '2026-01-05T10:00:00Z', site_id: 'a' }),
        d({ created_at: '2026-01-06T10:00:00Z', site_id: 'b' }),
        d({ created_at: '2026-01-07T10:00:00Z', site_id: 'b' }),
      ],
      2026,
      utc,
    )
    expect(s.sitesByActivity).toEqual([
      { siteId: 'b', count: 2 },
      { siteId: 'a', count: 1 },
    ])
  })

  it('returns nulls, not zeros, for an empty year', () => {
    const s = summarizeYear([], 2026, utc)
    expect(s.total).toBe(0)
    expect(s.busiestMonth).toBeNull()
    expect(s.longestFailStreak).toBeNull()
  })
})

describe('live-only deploy fields', () => {
  const base = {
    id: 'x', site_id: 's', state: 'ready', context: 'production', published_at: null, title: null, error_message: null,
    screenshot_url: null, branch: null, commit_ref: null, framework: null, deploy_ssl_url: null,
  }

  it('sums build seconds, counts agent deploys and groups sources', () => {
    const s = summarizeYear(
      [
        { ...base, id: '1', created_at: '2026-02-01T10:00:00Z', deploy_time: 40, deploy_source: 'github' },
        { ...base, id: '2', created_at: '2026-02-02T10:00:00Z', deploy_time: 20, deploy_source: 'cli', agent_runner_id: 'ar1' },
        { ...base, id: '3', created_at: '2026-02-03T10:00:00Z', deploy_time: null, deploy_source: 'github' },
        { ...base, id: '4', created_at: '2026-02-04T10:00:00Z' },
      ],
      2026,
      0,
    )
    expect(s.buildSeconds).toBe(60)
    expect(s.agentDeploys).toBe(1)
    expect(s.sources).toEqual([{ source: 'github', count: 2 }, { source: 'cli', count: 1 }, { source: 'unknown', count: 1 }])
  })

  it('reports unknown build time as null, not zero', () => {
    const s = summarizeYear([{ ...base, created_at: '2026-02-01T10:00:00Z' }], 2026, 0)
    expect(s.buildSeconds).toBeNull()
  })
})

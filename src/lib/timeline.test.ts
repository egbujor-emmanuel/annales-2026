import { describe, expect, it } from 'vitest'
import { axisLabels, coatsFrom, fractionIn, rulerDomain, sample, yearFraction } from './timeline'
import type { Deploy } from './types'

const d = (over: Partial<Deploy>): Deploy => ({
  id: 'x', site_id: 's', state: 'ready', context: 'production', created_at: '2026-01-01T00:00:00Z', published_at: null, title: null,
  error_message: null, screenshot_url: 'https://d33wubrfki0l68.cloudfront.net/x.webp', branch: null, commit_ref: null, framework: null, deploy_ssl_url: null, ...over,
})

describe('timeline', () => {
  it('keeps rendered, successful deploys oldest first', () => {
    const coats = coatsFrom(
      [
        d({ id: 'b', created_at: '2026-02-01T00:00:00Z' }),
        d({ id: 'a', created_at: '2026-01-01T00:00:00Z' }),
        d({ id: 'fail', state: 'error', error_message: 'Build script returned non-zero exit code: 2' }),
        d({ id: 'noshot', screenshot_url: null }),
        d({ id: 'preview', context: 'deploy-preview' }),
      ],
      { productionOnly: true },
    )
    expect(coats.map((c) => c.id)).toEqual(['a', 'b'])
  })

  it('includes previews when asked', () => {
    expect(coatsFrom([d({ id: 'p', context: 'deploy-preview' })], { productionOnly: false })).toHaveLength(1)
  })

  it('thins long lists but keeps the ends and the turning points', () => {
    const items = Array.from({ length: 100 }, (_, i) => i)
    const out = sample(items, 10, new Set([37]))
    expect(out).toContain(0)
    expect(out).toContain(99)
    expect(out).toContain(37)
    expect(out.length).toBeLessThanOrEqual(11)
    expect([...out].sort((a, b) => a - b)).toEqual(out)
    expect(sample([1, 2], 10)).toEqual([1, 2])
  })

  it('places dates on the year ruler', () => {
    expect(yearFraction('2026-01-01T00:00:00Z', 2026)).toBe(0)
    expect(yearFraction('2027-06-01T00:00:00Z', 2026)).toBe(1)
    expect(yearFraction('2026-07-02T12:00:00Z', 2026)).toBeCloseTo(0.5, 2)
  })
})

describe('ruler domain', () => {
  it('shows the whole year for a long history', () => {
    const d = rulerDomain(['2026-02-01T00:00:00Z', '2026-11-01T00:00:00Z'], 2026)
    expect(d.unit).toBe('month')
    expect(axisLabels(d, (m) => String(m))).toHaveLength(12)
  })

  it('zooms to days for a young history, at least a week wide', () => {
    const d = rulerDomain(['2026-12-07T10:00:00Z', '2026-12-08T09:00:00Z'], 2026)
    expect(d.unit).toBe('day')
    expect(d.end).toBe(Date.UTC(2026, 11, 9))
    expect(d.end - d.start).toBe(7 * 86_400_000)
    expect(fractionIn('2026-12-08T12:00:00Z', d)).toBeCloseTo(6.5 / 7, 5)
    const labels = axisLabels(d, (m) => ['Dec'][m - 11] ?? 'x')
    expect(labels[0]).toEqual([0, '2 Dec'])
    expect(labels.length).toBeLessThanOrEqual(8)
  })

  it('ignores other years and falls back to the year with no deploys', () => {
    expect(rulerDomain(['2025-12-31T00:00:00Z'], 2026)).toEqual({ start: Date.UTC(2026, 0, 1), end: Date.UTC(2027, 0, 1), unit: 'month' })
  })
})

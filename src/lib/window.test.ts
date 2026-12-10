import { describe, expect, it } from 'vitest'
import { compareWithReference, recordWindow, type ReferenceSite } from './window'

const NOW = Date.UTC(2026, 11, 9, 15)

describe('recordWindow', () => {
  it('starts the record at the retention cutoff when it falls inside the year', () => {
    expect(recordWindow([{ deploy_retention_in_days: 90 }], 2026, NOW)).toEqual({ from: '2026-09-10', days: 90, wholeYear: false })
  })

  it('reaches back to 1 January when retention covers the whole year', () => {
    expect(recordWindow([{ deploy_retention_in_days: 365 }], 2026, NOW)).toEqual({ from: '2026-01-01', days: 365, wholeYear: true })
  })

  it('uses the retention most sites share, and the longer one on a tie', () => {
    expect(recordWindow([{ deploy_retention_in_days: 30 }, { deploy_retention_in_days: 90 }, { deploy_retention_in_days: 90 }], 2026, NOW).days).toBe(90)
    expect(recordWindow([{ deploy_retention_in_days: 30 }, { deploy_retention_in_days: 90 }], 2026, NOW).days).toBe(90)
  })

  it('counts the record as whole when every site was created inside the window, so nothing older existed', () => {
    const young = [{ deploy_retention_in_days: 90, created_at: '2026-12-07T10:00:00Z' }]
    expect(recordWindow(young, 2026, NOW)).toEqual({ from: '2026-09-10', days: 90, wholeYear: true })
  })

  it('stays partial when any site is older than the window, or its creation date is unknown', () => {
    const mixed = [
      { deploy_retention_in_days: 90, created_at: '2026-12-07T10:00:00Z' },
      { deploy_retention_in_days: 90, created_at: '2026-03-01T10:00:00Z' },
    ]
    expect(recordWindow(mixed, 2026, NOW).wholeYear).toBe(false)
    expect(recordWindow([{ deploy_retention_in_days: 90, created_at: '2026-12-07T10:00:00Z' }, { deploy_retention_in_days: 90 }], 2026, NOW).wholeYear).toBe(
      false,
    )
  })

  it('claims nothing when Netlify reports no retention', () => {
    expect(recordWindow([{}, { deploy_retention_in_days: null }], 2026, NOW)).toEqual({ from: '2026-01-01', days: null, wholeYear: true })
  })
})

describe('compareWithReference', () => {
  const ref = (site: string, since: string, days: Record<string, number>): ReferenceSite => ({ site, since, days })
  const refs = [
    ref('a.io', '2026-04-01', { '2026-05-01': 5, '2026-09-20': 2, '2026-12-01': 1 }),
    ref('b.dev', '2026-05-01', { '2026-09-15': 4 }),
    ref('late.org', '2026-10-20', { '2026-11-01': 9 }),
  ]

  it('counts both sides over the same days and leaves out sites whose record starts later', () => {
    const c = compareWithReference(
      ['2026-09-12T10:00:00Z', '2026-12-05T10:00:00Z', '2026-12-09T10:00:00Z', '2026-03-01T00:00:00Z'],
      '2026-09-10',
      refs,
      '2026-12-08',
    )
    expect(c).toEqual({
      from: '2026-10-20',
      to: '2026-12-08',
      mine: 1,
      sites: [
        { site: 'b.dev', count: 0 },
        { site: 'a.io', count: 1 },
        { site: 'late.org', count: 9 },
      ],
      leftOut: 0,
    })
  })

  it('moves the start later only as far as needed to have enough sites', () => {
    const many = Array.from({ length: 10 }, (_, i) => ref(`s${i}.io`, `2026-0${Math.min(9, i + 1)}-01`, {}))
    const c = compareWithReference([], '2026-02-15', many, '2026-10-01')
    expect(c?.from).toBe('2026-08-01')
    expect(c?.sites).toHaveLength(8)
    expect(c?.leftOut).toBe(2)
  })

  it('never starts before the span where every reference record is dense', () => {
    const early = Array.from({ length: 8 }, (_, i) => ref(`e${i}.io`, '2026-04-01', { '2026-05-01': 50, '2026-09-10': 2, '2026-09-09': 7 }))
    const c = compareWithReference(['2026-03-01T10:00:00Z', '2026-09-10T10:00:00Z'], '2026-01-01', early, '2026-12-08')
    expect(c?.from).toBe('2026-09-10')
    expect(c?.mine).toBe(1)
    expect(c?.sites.every((s) => s.count === 2)).toBe(true)
  })

  it('returns null without usable reference sites', () => {
    expect(compareWithReference([], '2026-09-10', [ref('x', 'bad', {})], '2026-12-08')).toBeNull()
  })
})

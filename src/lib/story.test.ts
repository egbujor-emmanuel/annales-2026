import { describe, expect, it } from 'vitest'
import { bookendSite, busiestDay, calendarView, calendarYear, firstDeploy, longestRun, recoveryAfter } from './story'
import type { Deploy } from './types'
import { summarizeYear } from './year'

const d = (created_at: string, over: Partial<Deploy> = {}): Deploy => ({
  id: Math.random().toString(36).slice(2), site_id: 's1', state: 'ready', context: 'production', created_at, published_at: null,
  title: null, error_message: null, screenshot_url: null, branch: null, commit_ref: null, framework: null, deploy_ssl_url: null, ...over,
})
const failed = (created_at: string, site_id = 's1'): Deploy => d(created_at, { state: 'error', error_message: 'Build script returned non-zero exit code: 2', site_id })

describe('calendarYear', () => {
  it('has one cell per day, Monday-first, with deploys and failures on the right local day', () => {
    const cells = calendarYear([d('2026-03-10T09:00:00Z'), failed('2026-03-10T23:30:00Z'), d('2026-12-31T22:00:00Z')], 2026, 0)
    expect(cells).toHaveLength(365)
    expect(cells[0]).toMatchObject({ date: '2026-01-01', weekday: 3, week: 0 }) // 1 Jan 2026 is a Thursday
    expect(cells.find((c) => c.date === '2026-03-10')).toMatchObject({ deploys: 2, failed: 1 })
    expect(cells.at(-1)).toMatchObject({ date: '2026-12-31', deploys: 1 })
  })

  it('moves a late-evening UTC deploy to the next day for a visitor east of UTC', () => {
    const cells = calendarYear([d('2026-03-10T23:30:00Z')], 2026, 60)
    expect(cells.find((c) => c.date === '2026-03-11')?.deploys).toBe(1)
    expect(cells.find((c) => c.date === '2026-03-10')?.deploys).toBe(0)
  })

  it('counts the same active days as the year summary', () => {
    const deploys = [d('2026-02-01T10:00:00Z'), d('2026-02-01T12:00:00Z'), d('2026-02-02T10:00:00Z'), failed('2026-06-05T10:00:00Z')]
    const active = calendarYear(deploys, 2026, 0).filter((c) => c.deploys > 0).length
    expect(active).toBe(summarizeYear(deploys, 2026, 0).activeDays)
  })
})

describe('longestRun', () => {
  it('finds the run and its dates, matching the summary length', () => {
    const deploys = ['2026-04-01', '2026-04-02', '2026-04-03', '2026-05-10', '2026-05-11'].map((day) => d(`${day}T10:00:00Z`))
    expect(longestRun(deploys, 2026, 0)).toEqual({ length: 3, startDate: '2026-04-01', endDate: '2026-04-03' })
    expect(longestRun(deploys, 2026, 0)?.length).toBe(summarizeYear(deploys, 2026, 0).longestDayStreak)
  })

  it('is null for an empty year', () => {
    expect(longestRun([], 2026, 0)).toBeNull()
  })
})

describe('busiestDay', () => {
  it('picks the day with the most deploys and keeps its titles in order without repeats', () => {
    const deploys = [
      d('2026-07-01T08:00:00Z', { title: 'Add pricing page' }),
      d('2026-07-01T09:00:00Z', { title: 'Fix pricing typo\n\nbody' }),
      d('2026-07-01T10:00:00Z', { title: 'Fix pricing typo' }),
      d('2026-08-01T10:00:00Z', { title: 'Other day' }),
    ]
    expect(busiestDay(deploys, 2026, 0)).toEqual({ date: '2026-07-01', deploys: 3, titles: ['Add pricing page', 'Fix pricing typo'] })
  })

  it('gives the earliest day on a tie, and null with no deploys', () => {
    expect(busiestDay([d('2026-09-02T10:00:00Z'), d('2026-09-01T10:00:00Z')], 2026, 0)?.date).toBe('2026-09-01')
    expect(busiestDay([], 2026, 0)).toBeNull()
  })
})

describe('recoveryAfter', () => {
  it('returns the first successful build on that site after the streak', () => {
    const deploys = [failed('2026-10-01T10:00:00Z'), failed('2026-10-01T11:00:00Z'), d('2026-10-01T12:00:00Z', { title: 'Pin node 20', id: 'fix' }), d('2026-10-02T12:00:00Z')]
    const streak = summarizeYear(deploys, 2026, 0).longestFailStreak
    expect(recoveryAfter(deploys, streak)?.id).toBe('fix')
  })

  it('is null when the streak never ended in a success', () => {
    const deploys = [failed('2026-10-01T10:00:00Z'), failed('2026-10-01T11:00:00Z')]
    expect(recoveryAfter(deploys, summarizeYear(deploys, 2026, 0).longestFailStreak)).toBeNull()
  })
})

describe('calendarView', () => {
  it('closes up on the months with deploys when the whole year fits in two adjacent months', () => {
    const days = calendarYear([d('2026-12-07T10:00:00Z'), d('2026-12-09T10:00:00Z')], 2026, 0)
    expect(calendarView(days)).toEqual({ months: [11], closeUp: true })
    const two = calendarYear([d('2026-04-28T10:00:00Z'), d('2026-05-02T10:00:00Z')], 2026, 0)
    expect(calendarView(two)).toEqual({ months: [3, 4], closeUp: true })
  })

  it('shows all twelve months once the year spreads wider, and for an empty year', () => {
    const wide = calendarYear([d('2026-04-28T10:00:00Z'), d('2026-06-02T10:00:00Z')], 2026, 0)
    expect(calendarView(wide)).toEqual({ months: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], closeUp: false })
    expect(calendarView(calendarYear([], 2026, 0)).closeUp).toBe(false)
  })
})

describe('firstDeploy', () => {
  it('is the earliest deploy of the year, skipping cancelled ones and other years', () => {
    const early = d('2026-05-04T08:00:00Z', { title: 'Start' })
    const deploys = [d('2026-06-01T10:00:00Z'), d('2026-05-01T10:00:00Z', { state: 'error', error_message: 'Canceled build' }), early, d('2025-12-31T10:00:00Z')]
    expect(firstDeploy(deploys, 2026)).toBe(early)
    expect(firstDeploy([], 2026)).toBeNull()
  })
})

describe('bookendSite', () => {
  const coat = (siteId: string) => ({ siteId })
  it('keeps the preferred site when it has two photographed versions', () => {
    expect(bookendSite([coat('a'), coat('b'), coat('b'), coat('b'), coat('a')], 'a')).toBe('a')
  })
  it('falls back to the site with the most photographed versions, or none', () => {
    expect(bookendSite([coat('a'), coat('b'), coat('b'), coat('c'), coat('c'), coat('c')], 'a')).toBe('c')
    expect(bookendSite([coat('a'), coat('b')], 'a')).toBeNull()
  })
})

describe('year edges', () => {
  it('keeps a deploy that falls into next year in the visitor’s zone on the year’s last day, so the calendar matches the count', () => {
    const late = [d('2026-12-31T23:30:00Z')]
    const cells = calendarYear(late, 2026, 120) // UTC+2: 1 January 2027 locally
    expect(cells.reduce((n, c) => n + c.deploys, 0)).toBe(summarizeYear(late, 2026, 120).total)
    expect(cells.at(-1)?.deploys).toBe(1)
    expect(busiestDay(late, 2026, 120)?.date).toBe('2026-12-31')
    expect(longestRun(late, 2026, 120)?.endDate).toBe('2026-12-31')
  })

  it('keeps an early 1 January deploy west of UTC on the year’s first day', () => {
    const early = [d('2026-01-01T02:00:00Z')]
    expect(calendarYear(early, 2026, -300)[0].deploys).toBe(1)
  })
})

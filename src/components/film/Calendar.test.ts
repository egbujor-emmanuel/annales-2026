import { describe, expect, it } from 'vitest'
import { monthLabel } from './Calendar'
import type { DayCell } from '../../lib/story'

const cells = (from: string, to: string): DayCell[] => [{ date: from } as DayCell, { date: to } as DayCell]

describe('monthLabel', () => {
  it('names the day the kept record starts in the month that straddles it', () => {
    expect(monthLabel(8, cells('2026-09-01', '2026-09-30'), '2026-09-10')).toBe('September (from 10 September)')
  })

  it('leaves whole months and whole years alone', () => {
    expect(monthLabel(9, cells('2026-10-01', '2026-10-31'), '2026-09-10')).toBe('October')
    expect(monthLabel(8, cells('2026-09-01', '2026-09-30'), null)).toBe('September')
  })

  it('leaves the month alone when the record starts on its first day', () => {
    expect(monthLabel(8, cells('2026-09-01', '2026-09-30'), '2026-09-01')).toBe('September')
  })
})

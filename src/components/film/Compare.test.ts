import { describe, expect, it } from 'vitest'
import { nextValue } from './Compare'

describe('compare slider keys', () => {
  it('steps by 1 with arrows and by 10 with Shift or Page keys', () => {
    expect(nextValue('ArrowRight', false, 50)).toBe(51)
    expect(nextValue('ArrowLeft', false, 50)).toBe(49)
    expect(nextValue('ArrowRight', true, 50)).toBe(60)
    expect(nextValue('PageDown', false, 50)).toBe(40)
    expect(nextValue('PageUp', false, 50)).toBe(60)
  })

  it('jumps to the ends with Home and End and never leaves 0 to 100', () => {
    expect(nextValue('Home', false, 37)).toBe(0)
    expect(nextValue('End', false, 37)).toBe(100)
    expect(nextValue('ArrowLeft', true, 4)).toBe(0)
    expect(nextValue('ArrowRight', true, 96)).toBe(100)
  })

  it('ignores keys it does not handle, so Tab and Enter keep working', () => {
    expect(nextValue('Tab', false, 50)).toBeNull()
    expect(nextValue('Enter', false, 50)).toBeNull()
  })
})

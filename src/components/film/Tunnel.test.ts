import { describe, expect, it } from 'vitest'
import { cardAt } from './Tunnel'

describe('cardAt', () => {
  it('starts every card far away and invisible, and brings it past the camera', () => {
    expect(cardAt(0, 10, 0, false)).toEqual({ z: -1700, opacity: 0 })
    const mid = cardAt(0, 10, 0.3, false)
    expect(mid.opacity).toBe(1)
    expect(mid.z).toBeGreaterThan(-1700)
    expect(cardAt(0, 10, 1, false).opacity).toBe(0)
  })

  it('staggers later cards so they leave after earlier ones', () => {
    expect(cardAt(9, 10, 0.3, false).z).toBeLessThan(cardAt(0, 10, 0.3, false).z)
  })

  it('travels a shorter distance on phones', () => {
    expect(cardAt(0, 10, 0, true).z).toBe(-1200)
  })
})

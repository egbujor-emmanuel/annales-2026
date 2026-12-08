import { describe, expect, it } from 'vitest'
import { cardSize, offsetOf, pad2, restFor, springStep, wrap } from './YearCarousel'

describe('year carousel motion', () => {
  it('wraps indexes into the loop and measures distance the short way round', () => {
    expect(wrap(-1, 6)).toBe(5)
    expect(wrap(7, 6)).toBe(1)
    expect(offsetOf(5, 0, 6)).toBe(-1)
    expect(offsetOf(1, 0, 6)).toBe(1)
  })

  it('lands a flick on a whole slide, at most three away', () => {
    expect(restFor(2.4, 0)).toBe(2)
    expect(restFor(2.4, 100)).toBe(5)
    expect(restFor(2.4, -100)).toBe(-1)
  })

  it('settles the spring on its target', () => {
    let pos = 0
    let vel = 0
    for (let i = 0; i < 240; i++) [pos, vel] = springStep(pos, vel, 3, 1 / 60)
    expect(pos).toBeCloseTo(3, 3)
  })

  it('shapes cards like a 960x600 deploy screenshot and fits small screens', () => {
    const [w, h] = cardSize(1440, 620)
    expect(w / h).toBeCloseTo(1.6, 1)
    const [mw] = cardSize(390, 440)
    expect(mw).toBeLessThanOrEqual(Math.round(390 * 0.74))
  })

  it('pads the counter', () => {
    expect(pad2(3)).toBe('03')
    expect(pad2(12)).toBe('12')
  })
})

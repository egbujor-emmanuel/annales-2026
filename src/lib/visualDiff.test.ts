import { describe, expect, it } from 'vitest'
import { frameDistance, rankRedesigns } from './visualDiff'

const W = 48
const H = 30

function solid(v: number): Uint8Array {
  return new Uint8Array(W * H).fill(v)
}

function withBlock(base: Uint8Array, v: number, x0: number, y0: number, x1: number, y1: number): Uint8Array {
  const out = Uint8Array.from(base)
  for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) out[y * W + x] = v
  return out
}

describe('frameDistance', () => {
  it('is 0 for identical frames', () => {
    expect(frameDistance(solid(200), solid(200), W, H)).toBe(0)
  })

  it('is large for a dark-to-light redesign', () => {
    expect(frameDistance(solid(20), solid(235), W, H)).toBeGreaterThan(0.6)
  })

  it('is small for a tiny change', () => {
    const a = solid(240)
    const b = withBlock(a, 0, 2, 2, 4, 3)
    expect(frameDistance(a, b, W, H)).toBeLessThan(0.05)
  })

  it('ignores the bottom band where the preview toolbar sits', () => {
    const a = solid(240)
    const b = withBlock(a, 0, 0, H - 3, W, H)
    expect(frameDistance(a, b, W, H)).toBe(0)
  })

  it('rejects frames of the wrong size', () => {
    expect(() => frameDistance(new Uint8Array(4), solid(1), W, H)).toThrow('frame_size')
  })
})

describe('rankRedesigns', () => {
  it('returns the biggest changes, most recent first among ties, without neighbours', () => {
    const frames = [
      { id: 'a', gray: solid(240) },
      { id: 'b', gray: solid(238) },
      { id: 'c', gray: solid(30) }, // big change b->c
      { id: 'd', gray: solid(32) },
      { id: 'e', gray: withBlock(solid(32), 240, 0, 0, W, 14) }, // medium change d->e
      { id: 'f', gray: withBlock(solid(32), 240, 0, 0, W, 15) },
    ]
    const ranked = rankRedesigns(frames, W, H, { top: 2, minGap: 1, threshold: 0.1 })
    expect(ranked.map((r) => [r.beforeId, r.afterId])).toEqual([
      ['b', 'c'],
      ['d', 'e'],
    ])
    expect(ranked[0].score).toBeGreaterThan(ranked[1].score)
  })

  it('returns nothing when no change passes the threshold', () => {
    const frames = [
      { id: 'a', gray: solid(240) },
      { id: 'b', gray: solid(239) },
    ]
    expect(rankRedesigns(frames, W, H, { top: 3, minGap: 1, threshold: 0.1 })).toEqual([])
  })
})

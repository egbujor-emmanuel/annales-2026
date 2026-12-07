import { describe, expect, it } from 'vitest'
import fixture from './fixtures/real-probe-frames.json'
import { frameDistance, rankRedesigns } from './visualDiff'

// Real Netlify deploy screenshots (probe site, 2026-12-07): v1 -> v2 is a one-word text change,
// v2 -> v3 is a full dark redesign with a nav bar and a two-column layout.
const frames = fixture.frames.map((f) => ({ id: f.id, gray: Uint8Array.from(f.gray) }))
const { w, h } = fixture

describe('visual diff on real deploy screenshots', () => {
  it('scores a one-word text change as small', () => {
    expect(frameDistance(frames[0].gray, frames[1].gray, w, h)).toBeLessThan(0.05)
  })

  it('scores the dark redesign as large', () => {
    expect(frameDistance(frames[1].gray, frames[2].gray, w, h)).toBeGreaterThan(0.3)
  })

  it('ranks only the redesign', () => {
    const ranked = rankRedesigns(frames, w, h, { top: 3, minGap: 0, threshold: 0.15 })
    expect(ranked.map((r) => r.afterId)).toEqual([frames[2].id])
  })
})

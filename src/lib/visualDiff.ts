/** Fraction of the frame height ignored at the bottom (Netlify's preview toolbar lives there). */
export const IGNORE_BOTTOM = 0.12
const GRID_X = 8
const GRID_Y = 5
const BINS = 16
const BLOCK_WEIGHT = 0.6
const HIST_WEIGHT = 0.4

export interface Frame {
  id: string
  gray: Uint8Array
}

export interface Redesign {
  beforeId: string
  afterId: string
  index: number
  score: number
}

export interface RankOptions {
  top: number
  minGap: number
  threshold: number
}

function blockMeans(gray: Uint8Array, w: number, usableH: number): number[] {
  const out: number[] = []
  for (let gy = 0; gy < GRID_Y; gy += 1) {
    for (let gx = 0; gx < GRID_X; gx += 1) {
      const x0 = Math.floor((gx * w) / GRID_X)
      const x1 = Math.floor(((gx + 1) * w) / GRID_X)
      const y0 = Math.floor((gy * usableH) / GRID_Y)
      const y1 = Math.floor(((gy + 1) * usableH) / GRID_Y)
      let sum = 0
      let count = 0
      for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) {
        sum += gray[y * w + x]
        count += 1
      }
      out.push(count === 0 ? 0 : sum / count)
    }
  }
  return out
}

function histogram(gray: Uint8Array, w: number, usableH: number): number[] {
  const bins = new Array<number>(BINS).fill(0)
  const total = w * usableH
  for (let i = 0; i < total; i += 1) bins[Math.min(BINS - 1, Math.floor((gray[i] * BINS) / 256))] += 1
  return bins.map((b) => b / total)
}

/**
 * 1-D earth mover's distance between two normalised histograms, scaled to [0, 1].
 * Robust to bin-edge noise: a one-level brightness shift moves mass one bin, not the whole histogram.
 */
function earthMovers(ha: number[], hb: number[]): number {
  let cdfA = 0
  let cdfB = 0
  let total = 0
  for (let i = 0; i < ha.length; i += 1) {
    cdfA += ha[i]
    cdfB += hb[i]
    total += Math.abs(cdfA - cdfB)
  }
  return total / (ha.length - 1)
}

/**
 * Perceptual distance in [0, 1] between two downscaled grayscale frames:
 * a weighted mix of per-block brightness change (layout) and histogram change (palette).
 */
export function frameDistance(a: Uint8Array, b: Uint8Array, w: number, h: number): number {
  if (a.length !== w * h || b.length !== w * h) throw new Error('frame_size')
  const usableH = Math.max(1, Math.floor(h * (1 - IGNORE_BOTTOM)))
  const ba = blockMeans(a, w, usableH)
  const bb = blockMeans(b, w, usableH)
  const block = ba.reduce((acc, v, i) => acc + Math.abs(v - bb[i]), 0) / (ba.length * 255)
  const hist = earthMovers(histogram(a, w, usableH), histogram(b, w, usableH))
  return Math.round((BLOCK_WEIGHT * block + HIST_WEIGHT * hist) * 1e6) / 1e6
}

/** The biggest visual changes between consecutive frames (oldest first), with neighbours suppressed. */
export function rankRedesigns(frames: Frame[], w: number, h: number, opts: RankOptions): Redesign[] {
  const candidates: Redesign[] = []
  for (let i = 1; i < frames.length; i += 1) {
    const score = frameDistance(frames[i - 1].gray, frames[i].gray, w, h)
    if (score >= opts.threshold) candidates.push({ beforeId: frames[i - 1].id, afterId: frames[i].id, index: i, score })
  }
  candidates.sort((x, y) => y.score - x.score || y.index - x.index)
  const picked: Redesign[] = []
  for (const c of candidates) {
    if (picked.length >= opts.top) break
    if (picked.every((p) => Math.abs(p.index - c.index) > opts.minGap)) picked.push(c)
  }
  return picked
}

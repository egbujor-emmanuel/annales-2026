/** Rec. 601 luma, the same weighting used to build the real-screenshot fixture. */
export function toGray(rgba: Uint8ClampedArray | Uint8Array, w: number, h: number): Uint8Array {
  if (rgba.length !== w * h * 4) throw new Error('rgba_size')
  const out = new Uint8Array(w * h)
  for (let i = 0, p = 0; i < out.length; i += 1, p += 4) {
    out[i] = Math.round(0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2])
  }
  return out
}

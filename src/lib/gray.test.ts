import { describe, expect, it } from 'vitest'
import { toGray } from './gray'

describe('toGray', () => {
  it('converts RGBA to luma', () => {
    const px = Uint8ClampedArray.from([255, 255, 255, 255, 0, 0, 0, 255, 255, 0, 0, 255, 0, 255, 0, 255])
    expect(Array.from(toGray(px, 2, 2))).toEqual([255, 0, 76, 150])
  })

  it('refuses mismatched sizes', () => {
    expect(() => toGray(new Uint8ClampedArray(3), 1, 1)).toThrow('rgba_size')
  })
})

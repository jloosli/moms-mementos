import { describe, expect, it } from 'vitest'
import { fitWithin, movePhoto } from './photoDrafts'

describe('fitWithin', () => {
  it('scales the long edge down to 1600px, keeping the aspect ratio', () => {
    expect(fitWithin(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200 })
    expect(fitWithin(3000, 4000, 1600)).toEqual({ width: 1200, height: 1600 })
    expect(fitWithin(3333, 1000, 1600)).toEqual({ width: 1600, height: 480 })
  })

  it('leaves smaller images at their size', () => {
    expect(fitWithin(800, 600, 1600)).toEqual({ width: 800, height: 600 })
  })
})

describe('movePhoto', () => {
  it('moves a photo earlier or later in the order', () => {
    expect(movePhoto(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b'])
    expect(movePhoto(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c'])
  })

  it('ignores moves past either end', () => {
    expect(movePhoto(['a', 'b'], 0, -1)).toEqual(['a', 'b'])
    expect(movePhoto(['a', 'b'], 1, 2)).toEqual(['a', 'b'])
  })
})

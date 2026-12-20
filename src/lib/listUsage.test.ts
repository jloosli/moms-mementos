import { describe, expect, it } from 'vitest'
import { listUsage } from './listUsage'

describe('listUsage', () => {
  it('counts the Items using each Category and Location', () => {
    const items = [
      { categoryId: 'kitchen', locationId: 'attic' },
      { categoryId: 'kitchen', locationId: null },
      { categoryId: null, locationId: 'attic' },
      { categoryId: 'decor', locationId: 'den' },
    ]
    expect(listUsage(items)).toEqual({
      categories: { kitchen: 2, decor: 1 },
      locations: { attic: 2, den: 1 },
    })
  })
})

import { describe, expect, it } from 'vitest'
import { filterAdminItems } from './adminItems'
import type { GalleryItem } from './gallery'

const item = (id: string, number: number, title: string, categoryId: string | null = null): GalleryItem => ({
  id,
  number,
  title,
  description: '',
  photos: [],
  categoryId,
  locationId: null,
  createdAtMs: 0,
  distribution: { status: 'undecided', recipientFamilyGroupIds: [] },
})

const items = [
  item('a', 1, 'Teapot', 'kitchen'),
  item('b', 2, 'Clock', 'decor'),
  item('c', 12, 'Armchair'),
  item('d', 21, 'Blue teacup', 'kitchen'),
]
// Interest counts per Item id: b has 3, d has 1, a and c none.
const counts = new Map([['b', 3], ['d', 1]])
const ids = (search = '', categoryId = '') =>
  filterAdminItems(items, { search, categoryId }, (id) => counts.get(id) ?? 0).map((i) => i.id)

describe('filterAdminItems', () => {
  it('sorts by Interest count, highest first, then by Item number', () => {
    expect(ids()).toEqual(['b', 'd', 'a', 'c'])
  })

  it('keeps only Items in the chosen Category', () => {
    expect(ids('', 'kitchen')).toEqual(['d', 'a'])
  })

  it('matches the search against title or Item number', () => {
    expect(ids('tea')).toEqual(['d', 'a'])
    expect(ids('12')).toEqual(['c'])
  })
})

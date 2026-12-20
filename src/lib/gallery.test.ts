import { describe, expect, it } from 'vitest'
import { filterAndSortItems, type GalleryItem, type GalleryView } from './gallery'

const item = (id: string, number: number, title: string, extra: Partial<GalleryItem> = {}): GalleryItem => ({
  id,
  number,
  title,
  description: '',
  photos: [],
  categoryId: null,
  locationId: null,
  createdAtMs: number * 1000,
  ...extra,
})

const items = [
  item('a', 1, 'Teapot', { categoryId: 'kitchen', locationId: 'attic' }),
  item('b', 2, 'Clock', { categoryId: 'decor', locationId: 'den' }),
  item('c', 12, 'Armchair', { categoryId: null, locationId: 'attic' }),
  item('d', 21, 'Blue teacup', { categoryId: 'kitchen', locationId: null }),
]
const lists = {
  categories: { kitchen: 'Kitchen', decor: 'Decor' },
  locations: { attic: 'Attic', den: 'Den' },
}
const view = (over: Partial<GalleryView> = {}): GalleryView => ({
  search: '',
  categoryId: '',
  locationId: '',
  sort: 'title-asc',
  onlyMine: false,
  ...over,
})
const ids = (v: GalleryView, interested = new Set<string>()) =>
  filterAndSortItems(items, v, lists, interested).map((i) => i.id)

describe('filterAndSortItems', () => {
  it('sorts by title A-Z by default', () => {
    expect(ids(view())).toEqual(['c', 'd', 'b', 'a'])
  })

  it('sorts by title Z-A and newest first', () => {
    expect(ids(view({ sort: 'title-desc' }))).toEqual(['a', 'b', 'd', 'c'])
    expect(ids(view({ sort: 'newest' }))).toEqual(['d', 'c', 'b', 'a'])
  })

  it('sorts by Category and Location name, with unset entries last', () => {
    expect(ids(view({ sort: 'category' }))).toEqual(['b', 'd', 'a', 'c'])
    expect(ids(view({ sort: 'location' }))).toEqual(['c', 'a', 'b', 'd'])
  })

  it('searches titles case-insensitively', () => {
    expect(ids(view({ search: 'TEA' }))).toEqual(['d', 'a'])
  })

  it('searches by Item number, with or without #', () => {
    expect(ids(view({ search: '12' }))).toEqual(['c'])
    expect(ids(view({ search: '#2' }))).toEqual(['b'])
  })

  it('filters by Category, Location and own Interests', () => {
    expect(ids(view({ categoryId: 'kitchen' }))).toEqual(['d', 'a'])
    expect(ids(view({ locationId: 'attic' }))).toEqual(['c', 'a'])
    expect(ids(view({ onlyMine: true }), new Set(['b', 'c']))).toEqual(['c', 'b'])
  })
})

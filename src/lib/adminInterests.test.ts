import { describe, expect, it } from 'vitest'
import { interestsCsv, groupInterestsByItem } from './adminInterests'

const lists = { categories: { kitchen: 'Kitchen' }, locations: { attic: 'Attic' } }
const items = [
  { id: 'a', number: 3, title: 'Teapot "big"', categoryId: 'kitchen', locationId: 'attic' },
  { id: 'b', number: 7, title: 'Clock', categoryId: null, locationId: null },
]
const interests = [
  { itemId: 'a', uid: 'u1', email: 'ann@example.com', displayName: 'Ann' },
  { itemId: 'a', uid: 'u2', email: 'bo@example.com', displayName: '' },
]

describe('groupInterestsByItem', () => {
  it('groups Interests under their Item', () => {
    const grouped = groupInterestsByItem(interests)
    expect(grouped.get('a')?.map((i) => i.uid)).toEqual(['u1', 'u2'])
    expect(grouped.get('b')).toBeUndefined()
  })
})

describe('interestsCsv', () => {
  it('writes one row per Item with Item number, names from the lists and interested Members', () => {
    expect(interestsCsv(items, interests, lists)).toBe(
      [
        '"Item number","Title","Category","Location","Interested Members","Count"',
        '"3","Teapot ""big""","Kitchen","Attic","Ann (ann@example.com); bo@example.com","2"',
        '"7","Clock","","","","0"',
      ].join('\n'),
    )
  })
})

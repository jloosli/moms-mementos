import { describe, expect, it } from 'vitest'
import { groupInterestsByItem } from './adminInterests'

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

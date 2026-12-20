import { describe, expect, it } from 'vitest'
import { interestId, toInterestRecord } from './interests'

describe('interestId', () => {
  it('is the Member uid and Item ID joined by an underscore', () => {
    expect(interestId('ann', 'item7')).toBe('ann_item7')
  })
})

describe('toInterestRecord', () => {
  it('reads a stored Interest, with missing fields as empty strings', () => {
    expect(toInterestRecord({ uid: 'ann', itemId: 'item7', email: 'ann@example.com', displayName: 'Ann', createdAt: 1 })).toEqual({
      uid: 'ann', itemId: 'item7', email: 'ann@example.com', displayName: 'Ann',
    })
    expect(toInterestRecord({ uid: 'bo', itemId: 'item8' })).toEqual({ uid: 'bo', itemId: 'item8', email: '', displayName: '' })
  })
})

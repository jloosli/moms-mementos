import { describe, expect, it } from 'vitest'
import { byName } from './names'

describe('byName', () => {
  it('lists ID -> name entries for a picker, by name, ignoring case', () => {
    expect(byName({ g1: 'smith', g2: "Jane's family", g3: 'Adams' })).toEqual([
      { id: 'g3', name: 'Adams' },
      { id: 'g2', name: "Jane's family" },
      { id: 'g1', name: 'smith' },
    ])
  })
})

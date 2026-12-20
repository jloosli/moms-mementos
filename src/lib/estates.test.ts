import { describe, expect, it } from 'vitest'
import { chooseLanding, resolveEstate, type MyEstate } from './estates'

const estate = (slug: string, role: MyEstate['role'] = 'member'): MyEstate => ({
  id: `id-${slug}`,
  slug,
  name: slug.toUpperCase(),
  role,
  interestsOpen: true,
  welcomeNote: '',
})

describe('chooseLanding', () => {
  it('shows the no-Estates screen when the person has none', () => {
    expect(chooseLanding([], null)).toEqual({ kind: 'none' })
    expect(chooseLanding([], 'portia')).toEqual({ kind: 'none' })
  })

  it('goes straight to the only Estate', () => {
    expect(chooseLanding([estate('portia')], null)).toEqual({ kind: 'estate', slug: 'portia' })
    expect(chooseLanding([estate('portia')], 'gone')).toEqual({ kind: 'estate', slug: 'portia' })
  })

  it('goes to the last-used Estate when the person is in several', () => {
    expect(chooseLanding([estate('a'), estate('b')], 'b')).toEqual({ kind: 'estate', slug: 'b' })
  })

  it('shows the picker when there are several and no usable last-used Estate', () => {
    expect(chooseLanding([estate('a'), estate('b')], null)).toEqual({ kind: 'picker' })
    expect(chooseLanding([estate('a'), estate('b')], 'left-this-one')).toEqual({ kind: 'picker' })
  })
})

describe('resolveEstate', () => {
  it("finds a slug among the person's own Estates", () => {
    expect(resolveEstate([estate('a'), estate('b')], 'b')?.id).toBe('id-b')
  })

  it('returns null for a slug the person is not a Member of', () => {
    expect(resolveEstate([estate('a')], 'b')).toBeNull()
  })
})

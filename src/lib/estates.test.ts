import { describe, expect, it } from 'vitest'
import { chooseLanding, resolveEstate, toRole, withLiveEstate, type MyEstate } from './estates'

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

describe('withLiveEstate', () => {
  it('shows the current Estate under its live name in the list, kept sorted by name', () => {
    const list = [estate('a'), estate('b')] // names A, B
    const renamed = { ...estate('b'), name: '0 First' }
    expect(withLiveEstate(list, renamed).map((e) => e.name)).toEqual(['0 First', 'A'])
  })

  it('leaves the list alone when there is no current Estate', () => {
    const list = [estate('a')]
    expect(withLiveEstate(list, undefined)).toBe(list)
  })
})

describe('toRole', () => {
  it('reads "estateAdmin" as an Estate Admin and anything else as a Member', () => {
    expect(toRole('estateAdmin')).toBe('estateAdmin')
    expect(toRole('member')).toBe('member')
    expect(toRole(undefined)).toBe('member')
    expect(toRole('owner')).toBe('member')
  })
})

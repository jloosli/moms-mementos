import { describe, expect, it } from 'vitest'
import { ADMIN_AREAS, adminAreaPath, adminAreaSummaries, landingArea, parseAdminArea } from './adminAreas'

describe('landingArea', () => {
  it('lands on Items while Interests are open', () => {
    expect(landingArea(true)).toBe('items')
  })

  it('lands on Distribution once Interests are closed', () => {
    expect(landingArea(false)).toBe('distribution')
  })
})

describe('parseAdminArea', () => {
  it('recognises the four area segments', () => {
    expect(['items', 'members', 'distribution', 'settings'].map(parseAdminArea)).toEqual([
      'items',
      'members',
      'distribution',
      'settings',
    ])
  })

  it('rejects unknown segments', () => {
    expect(parseAdminArea('whatever')).toBeNull()
    expect(parseAdminArea('')).toBeNull()
    expect(parseAdminArea(undefined)).toBeNull()
    expect(parseAdminArea('Items')).toBeNull()
  })
})

describe('ADMIN_AREAS', () => {
  it('lists the areas in the order the navigation shows them', () => {
    expect(ADMIN_AREAS.map((a) => a.label)).toEqual(['Items', 'Members', 'Distribution', 'Settings'])
  })
})

describe('adminAreaPath', () => {
  it('builds the URL of an area in an Estate', () => {
    expect(adminAreaPath('portia', 'members')).toBe('/e/portia/admin/members')
  })
})

describe('adminAreaSummaries', () => {
  const counts = { items: 312, members: 14, pendingInvites: 2, interests: 88, interestsOpen: false }

  it('summarises each area in one line', () => {
    expect(adminAreaSummaries(counts)).toEqual({
      items: '312 Items',
      members: '14 Members · 2 pending',
      distribution: '88 Interests · closed',
      settings: 'Name, Categories, Locations',
    })
  })

  it('says when Interests are open', () => {
    expect(adminAreaSummaries({ ...counts, interestsOpen: true }).distribution).toBe('88 Interests · open')
  })

  it('uses the singular for one', () => {
    const s = adminAreaSummaries({ items: 1, members: 1, pendingInvites: 1, interests: 1, interestsOpen: true })
    expect(s.items).toBe('1 Item')
    expect(s.members).toBe('1 Member · 1 pending')
    expect(s.distribution).toBe('1 Interest · open')
  })

  it('leaves out pending when there are no pending Invites', () => {
    expect(adminAreaSummaries({ ...counts, pendingInvites: 0 }).members).toBe('14 Members')
  })

  it('leaves out a summary whose counts are still loading', () => {
    const s = adminAreaSummaries({ ...counts, items: null, members: null, interests: null })
    expect(s.items).toBeUndefined()
    expect(s.members).toBeUndefined()
    expect(s.distribution).toBeUndefined()
    expect(s.settings).toBe('Name, Categories, Locations')
  })
})

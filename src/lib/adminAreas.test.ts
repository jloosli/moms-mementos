import { describe, expect, it } from 'vitest'
import { ADMIN_AREAS, adminAreaPath, landingArea, parseAdminArea } from './adminAreas'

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

import { describe, expect, it } from 'vitest'
import { addItemLinkState, addItemPath, afterSave, emptySession, leaveAddItem, readSession, showsAddItemButton } from './addItemFlow'

const vase = { id: 'i1', number: 41, title: 'Blue vase', categoryId: 'glass', locationId: 'den' }

describe('afterSave', () => {
  it('lists the saved Item with its Item number and keeps its Location and Category for the next Item', () => {
    const s = afterSave(emptySession, vase)
    expect(s.added).toEqual([{ id: 'i1', number: 41, title: 'Blue vase' }])
    expect(s.sticky).toEqual({ categoryId: 'glass', locationId: 'den' })
  })

  it('adds later Items after earlier ones and takes the latest picks', () => {
    const s = afterSave(afterSave(emptySession, vase), { id: 'i2', number: 42, title: 'Lamp', categoryId: null, locationId: 'den' })
    expect(s.added.map((a) => a.number)).toEqual([41, 42])
    expect(s.sticky).toEqual({ categoryId: null, locationId: 'den' })
  })
})

describe('readSession', () => {
  it('restores a session kept in the history entry, so a refresh stays in the flow', () => {
    const s = afterSave(emptySession, vase)
    expect(readSession(JSON.parse(JSON.stringify({ addItem: s })))).toEqual(s)
  })

  it('starts empty when the history entry holds no session or something else', () => {
    expect(readSession(null)).toEqual(emptySession)
    expect(readSession({ from: '/e/portia/' })).toEqual(emptySession)
    expect(readSession({ addItem: { added: 'nope' } })).toEqual(emptySession)
  })
})

describe('addItemPath', () => {
  it('is the Items area\'s new route', () => {
    expect(addItemPath('portia')).toBe('/e/portia/admin/items/new')
  })
})

describe('leaveAddItem', () => {
  it('goes back to where the flow was opened from when an in-app link opened it', () => {
    expect(leaveAddItem('portia', addItemLinkState)).toEqual({ back: true })
  })

  it('still goes back after Items were saved, which keeps the session in the same history entry', () => {
    const state = { ...addItemLinkState, addItem: afterSave(emptySession, vase) }
    expect(leaveAddItem('portia', JSON.parse(JSON.stringify(state)))).toEqual({ back: true })
  })

  it('falls back to Items when the flow was opened from the URL directly, even in a tab with history', () => {
    expect(leaveAddItem('portia', null)).toEqual({ back: false, to: '/e/portia/admin/items' })
    expect(leaveAddItem('portia', undefined)).toEqual({ back: false, to: '/e/portia/admin/items' })
    expect(leaveAddItem('portia', { addItem: emptySession })).toEqual({ back: false, to: '/e/portia/admin/items' })
  })
})

describe('showsAddItemButton', () => {
  it('shows the floating "+" on all four admin areas', () => {
    for (const area of ['items', 'members', 'distribution', 'settings']) {
      expect(showsAddItemButton('portia', `/e/portia/admin/${area}`)).toBe(true)
    }
    expect(showsAddItemButton('portia', '/e/portia/admin/members/')).toBe(true)
  })

  it('hides it inside the Add Item flow and anywhere that is not an area', () => {
    expect(showsAddItemButton('portia', '/e/portia/admin/items/new')).toBe(false)
    expect(showsAddItemButton('portia', '/e/portia/admin')).toBe(false)
    expect(showsAddItemButton('portia', '/e/portia/admin/whatever')).toBe(false)
    expect(showsAddItemButton('portia', '/e/other/admin/items')).toBe(false)
  })
})

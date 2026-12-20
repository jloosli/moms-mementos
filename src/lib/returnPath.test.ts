import { describe, expect, it } from 'vitest'
import { safeReturnPath } from './returnPath'

describe('safeReturnPath', () => {
  it('returns to an in-app deep link after sign-in', () => {
    expect(safeReturnPath('/e/portia/admin')).toBe('/e/portia/admin')
    expect(safeReturnPath('/e/portia/?q=1')).toBe('/e/portia/?q=1')
  })

  it('falls back to / for anything else', () => {
    expect(safeReturnPath(undefined)).toBe('/')
    expect(safeReturnPath('')).toBe('/')
    expect(safeReturnPath('//evil.example.com')).toBe('/')
    expect(safeReturnPath('https://evil.example.com')).toBe('/')
    expect(safeReturnPath('/login')).toBe('/')
  })
})

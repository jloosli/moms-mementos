import { describe, expect, it } from 'vitest'
import { emailLinkContinueUrl, safeReturnPath } from './returnPath'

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

describe('emailLinkContinueUrl', () => {
  it('brings an emailed sign-in link back to the login page, carrying the deep link', () => {
    expect(emailLinkContinueUrl('https://app.test', '/e/portia/')).toBe('https://app.test/login?from=%2Fe%2Fportia%2F')
  })

  it('drops a deep link that is not a path inside this app', () => {
    expect(emailLinkContinueUrl('https://app.test', '//evil.example.com')).toBe('https://app.test/login')
    expect(emailLinkContinueUrl('https://app.test', undefined)).toBe('https://app.test/login')
    expect(emailLinkContinueUrl('https://app.test', '/')).toBe('https://app.test/login')
  })
})

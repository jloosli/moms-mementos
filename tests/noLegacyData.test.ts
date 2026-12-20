import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// After the cut-over nothing may read the old single-tenant data: top-level
// items/interests, users.isAdmin, or the retired Airtable sync.
function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return sourceFiles(path)
    return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : []
  })
}

const files = [...sourceFiles('src'), ...sourceFiles('functions/src')]

describe('app and function code', () => {
  it('has source files to check', () => {
    expect(files.length).toBeGreaterThan(0)
  })

  it.each([
    ['top-level items/interests', /\b(collection|doc)\(\s*\w+\s*,\s*["'`](items|interests)["'`]/],
    ['users.isAdmin', /isAdmin/],
    ['the Airtable sync', /syncAirtable|airtableRecordId|lastSynced|AIRTABLE_PAT/],
  ])('never refers to %s', (_label, pattern) => {
    const offenders = files.filter((f) => pattern.test(readFileSync(f, 'utf8')))
    expect(offenders).toEqual([])
  })
})

describe('scripts', () => {
  it('no longer include the Airtable sync', () => {
    expect(existsSync('scripts/sync-airtable.ts')).toBe(false)
  })
})

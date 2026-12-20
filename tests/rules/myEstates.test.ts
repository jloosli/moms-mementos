import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { doc, setDoc, type Firestore } from 'firebase/firestore'
import { fetchMyEstates } from '../../src/lib/estateData'
import { resolveEstate } from '../../src/lib/estates'

// Runs the app's own "which Estates am I in?" code against the real rules,
// with data shaped like scripts/migrate-to-estates output.
let env: RulesTestEnvironment

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-moms-mementos',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  })
})

afterAll(async () => {
  await env?.cleanup()
})

beforeEach(async () => {
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    await setDoc(doc(db, 'estates/portia'), { name: 'Portia Loosli', slug: 'portia', interestsOpen: true, itemCounter: 3, createdAt: new Date() })
    await setDoc(doc(db, 'estates/e2'), { name: 'Grandpa Joe', slug: 'grandpa-joe', interestsOpen: false, welcomeNote: 'Hello', itemCounter: 0, createdAt: new Date() })
    await setDoc(doc(db, 'estates/e3'), { name: 'Someone Else', slug: 'someone-else', interestsOpen: true, itemCounter: 0, createdAt: new Date() })
    const member = (estateId: string, uid: string, role: string) =>
      setDoc(doc(db, `estates/${estateId}/members/${uid}`), { uid, role, email: `${uid}@example.com`, displayName: uid })
    await member('portia', 'alice', 'estateAdmin')
    await member('e2', 'alice', 'member')
    await member('e3', 'olga', 'estateAdmin')
  })
})

const dbAs = (uid: string) => env.authenticatedContext(uid).firestore() as unknown as Firestore

describe('fetchMyEstates', () => {
  it("returns only the caller's Estates, with their role", async () => {
    const estates = await fetchMyEstates(dbAs('alice'), 'alice')
    expect(estates).toEqual([
      { id: 'e2', name: 'Grandpa Joe', slug: 'grandpa-joe', role: 'member', interestsOpen: false, welcomeNote: 'Hello' },
      { id: 'portia', name: 'Portia Loosli', slug: 'portia', role: 'estateAdmin', interestsOpen: true, welcomeNote: '' },
    ])
  })

  it('returns nothing for someone with no Estates', async () => {
    expect(await fetchMyEstates(dbAs('stranger'), 'stranger')).toEqual([])
  })

  it("leaves an outsider unable to resolve a real Estate's slug", async () => {
    const estates = await fetchMyEstates(dbAs('olga'), 'olga')
    expect(resolveEstate(estates, 'portia')).toBeNull()
    expect(resolveEstate(estates, 'someone-else')?.id).toBe('e3')
  })
})

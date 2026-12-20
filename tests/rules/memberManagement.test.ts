import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { assertFails, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, type Firestore } from 'firebase/firestore'
import { countMyInterests, watchMyMembership, type Membership } from '../../src/lib/memberData'

// Member management (#31): what the app reads with the real rules.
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
    await setDoc(doc(db, 'estates/portia'), { name: 'Portia', slug: 'portia', interestsOpen: true, itemCounter: 2, createdAt: new Date() })
    const member = (uid: string, role: string) =>
      setDoc(doc(db, `estates/portia/members/${uid}`), { uid, role, email: `${uid}@example.com`, displayName: uid })
    await member('admin', 'estateAdmin')
    await member('alice', 'member')
    await member('bob', 'member')
    const interest = (uid: string, itemId: string) =>
      setDoc(doc(db, `estates/portia/interests/${uid}_${itemId}`), { uid, itemId, email: '', displayName: '', createdAt: new Date() })
    await interest('alice', 'item1')
    await interest('alice', 'item2')
    await interest('bob', 'item1')
  })
})

const dbAs = (uid: string) => env.authenticatedContext(uid).firestore() as unknown as Firestore

describe('membership list privacy', () => {
  it("a Member can't read other member records or list them", async () => {
    await assertFails(getDoc(doc(dbAs('alice'), 'estates/portia/members/bob')))
    await assertFails(getDocs(collection(dbAs('alice'), 'estates/portia/members')))
  })
})

describe('countMyInterests', () => {
  it("counts the caller's own Interests (for the Leave confirmation)", async () => {
    expect(await countMyInterests({ db: dbAs('alice'), estateId: 'portia' }, 'alice')).toBe(2)
    expect(await countMyInterests({ db: dbAs('admin'), estateId: 'portia' }, 'admin')).toBe(0)
  })
})

describe('watchMyMembership', () => {
  it('reports the role live, and null once the member record is deleted (removed while signed in)', async () => {
    const seen: (Membership | null)[] = []
    const stop = watchMyMembership({ db: dbAs('alice'), estateId: 'portia' }, 'alice', (m) => seen.push(m), () => {})
    await expect.poll(() => seen.length).toBeGreaterThan(0)
    expect(seen.at(-1)).toEqual({ role: 'member', familyGroupId: null })
    await env.withSecurityRulesDisabled((ctx) => deleteDoc(doc(ctx.firestore(), 'estates/portia/members/alice')))
    await expect.poll(() => seen.at(-1)).toBeNull()
    stop()
  })
})

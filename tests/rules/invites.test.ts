import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import { doc, getDoc, serverTimestamp, setDoc, updateDoc, type Firestore } from 'firebase/firestore'
import { createInvite, revokeInvite } from '../../src/lib/inviteData'

// Runs the app's own Invite code (the Members area) against the real rules.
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
    await setDoc(doc(db, 'estates/portia'), { name: 'Portia', slug: 'portia', interestsOpen: true, itemCounter: 0, createdAt: new Date() })
    await setDoc(doc(db, 'estates/other'), { name: 'Other', slug: 'other', interestsOpen: true, itemCounter: 0, createdAt: new Date() })
    const member = (estateId: string, uid: string, role: string) =>
      setDoc(doc(db, `estates/${estateId}/members/${uid}`), { uid, role, email: `${uid}@example.com`, displayName: uid })
    await member('portia', 'admin', 'estateAdmin')
    await member('portia', 'alice', 'member')
    await member('other', 'olga', 'estateAdmin')
    await setDoc(doc(db, 'estates/portia/invites/pending@example.com'), {
      email: 'pending@example.com', role: 'member', invitedBy: 'admin', createdAt: new Date(),
    })
  })
})

const dbAs = (uid: string) => env.authenticatedContext(uid).firestore() as unknown as Firestore
const raw = (uid: string) => env.authenticatedContext(uid).firestore()
// Reads past the rules, to check what was actually stored.
async function stored(path: string) {
  let data: Record<string, unknown> | undefined
  await env.withSecurityRulesDisabled(async (ctx) => {
    data = (await getDoc(doc(ctx.firestore(), path))).data()
  })
  return data
}

describe('createInvite', () => {
  it('lets an Estate Admin invite by email and role, keyed by the lower-cased address', async () => {
    const email = await createInvite({ db: dbAs('admin'), estateId: 'portia' }, { email: ' Foo@Example.com ', role: 'member', invitedBy: 'admin' })
    expect(email).toBe('foo@example.com')
    expect(await stored('estates/portia/invites/foo@example.com')).toMatchObject({ email: 'foo@example.com', role: 'member', invitedBy: 'admin' })
    await assertSucceeds(createInvite({ db: dbAs('admin'), estateId: 'portia' }, { email: 'b@example.com', role: 'estateAdmin', invitedBy: 'admin' }))
  })

  it('is refused for a Member', async () => {
    await assertFails(createInvite({ db: dbAs('alice'), estateId: 'portia' }, { email: 'x@example.com', role: 'member', invitedBy: 'alice' }))
  })

  it("is refused for another Estate's Estate Admin, or when signed out", async () => {
    await assertFails(createInvite({ db: dbAs('olga'), estateId: 'portia' }, { email: 'x@example.com', role: 'member', invitedBy: 'olga' }))
    const anonDb = env.unauthenticatedContext().firestore()
    await assertFails(setDoc(doc(anonDb, 'estates/portia/invites/x@example.com'), { email: 'x@example.com', role: 'member', invitedBy: 'x', createdAt: serverTimestamp() }))
  })

  it('rejects a malformed address before writing', async () => {
    await expect(createInvite({ db: dbAs('admin'), estateId: 'portia' }, { email: 'nope', role: 'member', invitedBy: 'admin' })).rejects.toThrow(/valid email/)
  })
})

describe('invite rules', () => {
  const invite = (email: string, extra: Record<string, unknown> = {}) => ({
    email, role: 'member', invitedBy: 'admin', createdAt: serverTimestamp(), ...extra,
  })

  it('require the document ID to be the lower-cased email', async () => {
    await assertFails(setDoc(doc(raw('admin'), 'estates/portia/invites/x@example.com'), invite('y@example.com')))
    await assertFails(setDoc(doc(raw('admin'), 'estates/portia/invites/X@example.com'), invite('X@example.com')))
  })

  it('require a known role', async () => {
    await assertFails(setDoc(doc(raw('admin'), 'estates/portia/invites/x@example.com'), invite('x@example.com', { role: 'owner' })))
  })

  it('record the inviting Estate Admin and the server time, and nothing else', async () => {
    await assertFails(setDoc(doc(raw('admin'), 'estates/portia/invites/x@example.com'), invite('x@example.com', { invitedBy: 'someone' })))
    await assertFails(setDoc(doc(raw('admin'), 'estates/portia/invites/x@example.com'), invite('x@example.com', { createdAt: new Date(0) })))
    await assertFails(setDoc(doc(raw('admin'), 'estates/portia/invites/x@example.com'), invite('x@example.com', { uid: 'x' })))
  })

  it('cannot be edited; revoke and re-invite instead', async () => {
    await assertFails(updateDoc(doc(raw('admin'), 'estates/portia/invites/pending@example.com'), { role: 'estateAdmin' }))
  })

  it('can be read by Estate Admins only', async () => {
    await assertSucceeds(getDoc(doc(raw('admin'), 'estates/portia/invites/pending@example.com')))
    await assertFails(getDoc(doc(raw('alice'), 'estates/portia/invites/pending@example.com')))
    await assertFails(getDoc(doc(raw('olga'), 'estates/portia/invites/pending@example.com')))
  })
})

describe('revokeInvite', () => {
  it('lets an Estate Admin revoke a pending Invite', async () => {
    await assertSucceeds(revokeInvite({ db: dbAs('admin'), estateId: 'portia' }, 'Pending@Example.com'))
    expect(await stored('estates/portia/invites/pending@example.com')).toBeUndefined()
  })

  it('is refused for a Member or another Estate\'s Estate Admin', async () => {
    await assertFails(revokeInvite({ db: dbAs('alice'), estateId: 'portia' }, 'pending@example.com'))
    await assertFails(revokeInvite({ db: dbAs('olga'), estateId: 'portia' }, 'pending@example.com'))
  })
})

import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { assertFails, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { doc, getDoc, onSnapshot, setDoc, updateDoc, type Firestore } from 'firebase/firestore'
import { setDistribution, setRecipient } from '../../src/lib/distributionData'
import { distributionLabel, readDistribution, toggleRecipient, NOT_GIVEN, UNDECIDED } from '../../src/lib/distribution'
import { watchMyMembership } from '../../src/lib/memberData'

// Distribution (#33) with the real rules: only Estate Admins write an
// Item's distributionStatus and recipientFamilyGroupIds.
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

const groups = { smith: 'Smith', jones: 'Jones' }

beforeEach(async () => {
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    await setDoc(doc(db, 'estates/portia'), { name: 'Portia', slug: 'portia', interestsOpen: true, itemCounter: 1, createdAt: new Date() })
    await setDoc(doc(db, 'estates/portia/members/admin'), { uid: 'admin', role: 'estateAdmin', email: 'admin@example.com', displayName: 'Admin' })
    await setDoc(doc(db, 'estates/portia/members/admin2'), { uid: 'admin2', role: 'estateAdmin', email: 'admin2@example.com', displayName: 'Admin 2' })
    await setDoc(doc(db, 'estates/portia/members/alice'), { uid: 'alice', role: 'member', email: 'alice@example.com', displayName: 'Alice', familyGroupId: 'smith' })
    for (const [id, name] of Object.entries(groups)) await setDoc(doc(db, `estates/portia/familyGroups/${id}`), { name })
    await setDoc(doc(db, 'estates/portia/items/teapot'), {
      number: 1, title: 'Teapot', photos: [], categoryId: null, locationId: null, description: '',
      createdAt: new Date(), distributionStatus: 'undecided', recipientFamilyGroupIds: [],
    })
  })
})

const dbAs = (uid: string) => env.authenticatedContext(uid).firestore() as unknown as Firestore
const store = (uid: string) => ({ db: dbAs(uid), estateId: 'portia' })
const teapot = (uid: string) => doc(dbAs(uid), 'estates/portia/items/teapot')

describe('recording Distribution', () => {
  it('giving an Item to two groups shows "Shared" on its card for Members immediately', async () => {
    const labels: (string | null)[] = []
    const stop = onSnapshot(teapot('alice'), (snap) => labels.push(distributionLabel(readDistribution(snap.data() ?? {}), groups)))
    const shared = toggleRecipient(toggleRecipient(UNDECIDED, 'smith', true), 'jones', true)
    await setDistribution(store('admin'), 'teapot', shared)
    await expect.poll(() => labels.at(-1)).toBe('Shared')
    stop()
  })

  it('two Estate Admins ticking different Recipients at once both count', async () => {
    await Promise.all([
      setRecipient(store('admin'), 'teapot', 'smith', true),
      setRecipient(store('admin2'), 'teapot', 'jones', true),
    ])
    const d = readDistribution((await getDoc(teapot('admin'))).data()!)
    expect(d.status).toBe('given')
    expect([...d.recipientFamilyGroupIds].sort()).toEqual(['jones', 'smith'])
  })

  it('unticking the last Recipient makes the Item Undecided, from the current Item not a stale copy', async () => {
    await setRecipient(store('admin'), 'teapot', 'smith', true)
    await setRecipient(store('admin'), 'teapot', 'jones', true)
    await setRecipient(store('admin2'), 'teapot', 'smith', false)
    expect(readDistribution((await getDoc(teapot('admin'))).data()!)).toEqual({ status: 'given', recipientFamilyGroupIds: ['jones'] })
    await setRecipient(store('admin'), 'teapot', 'jones', false)
    expect(readDistribution((await getDoc(teapot('admin'))).data()!)).toEqual(UNDECIDED)
  })

  it('a group can be a Recipient with no Interests from its Members', async () => {
    await setDistribution(store('admin'), 'teapot', { status: 'given', recipientFamilyGroupIds: ['jones'] })
    const snap = await getDoc(teapot('alice'))
    expect(distributionLabel(readDistribution(snap.data()!), groups)).toBe('Given to the Jones Family Group')
  })

  it('any status can go back to Undecided', async () => {
    await setDistribution(store('admin'), 'teapot', NOT_GIVEN)
    expect((await getDoc(teapot('admin'))).get('distributionStatus')).toBe('notGiven')
    await setDistribution(store('admin'), 'teapot', UNDECIDED)
    expect((await getDoc(teapot('admin'))).get('distributionStatus')).toBe('undecided')
  })

  it("Members can't write Distribution fields", async () => {
    await assertFails(setDistribution(store('alice'), 'teapot', { status: 'given', recipientFamilyGroupIds: ['smith'] }))
    await assertFails(setDistribution(store('alice'), 'teapot', NOT_GIVEN))
    await assertFails(updateDoc(teapot('alice'), { recipientFamilyGroupIds: ['smith'] }))
    await assertFails(updateDoc(teapot('alice'), { distributionStatus: 'notGiven' }))
  })

  it('rules refuse inconsistent Distribution fields', async () => {
    await assertFails(updateDoc(teapot('admin'), { distributionStatus: 'given', recipientFamilyGroupIds: [] }))
    await assertFails(updateDoc(teapot('admin'), { distributionStatus: 'notGiven', recipientFamilyGroupIds: ['smith'] }))
    await assertFails(updateDoc(teapot('admin'), { distributionStatus: 'undecided', recipientFamilyGroupIds: ['smith'] }))
    await assertFails(updateDoc(teapot('admin'), { distributionStatus: 'won', recipientFamilyGroupIds: [] }))
    await assertFails(updateDoc(teapot('admin'), { distributionStatus: 'given', recipientFamilyGroupIds: 'smith' }))
  })
})

describe("a Member's own Family Group", () => {
  it('watchMyMembership reports it, for the "Given to my Family Group" filter', async () => {
    const membership = await new Promise((resolve, reject) => {
      const stop = watchMyMembership({ db: dbAs('alice'), estateId: 'portia' }, 'alice', (m) => { stop(); resolve(m) }, reject)
    })
    expect(membership).toEqual({ role: 'member', familyGroupId: 'smith' })
  })
})


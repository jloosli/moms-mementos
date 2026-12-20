import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { assertFails, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { doc, getDoc, setDoc, updateDoc, type Firestore } from 'firebase/firestore'
import {
  FamilyGroupIsRecipientError,
  setMemberFamilyGroup,
  countItemsReceivedBy,
  createFamilyGroup,
  deleteFamilyGroup,
  renameFamilyGroup,
} from '../../src/lib/familyGroups'

// Family Groups (#32) with the real rules. A Member's group is the
// familyGroupId field on their member record.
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
    await setDoc(doc(db, 'estates/portia'), { name: 'Portia', slug: 'portia', interestsOpen: true, itemCounter: 1, createdAt: new Date() })
    await setDoc(doc(db, 'estates/other'), { name: 'Other', slug: 'other', interestsOpen: true, itemCounter: 0, createdAt: new Date() })
    const member = (estateId: string, uid: string, role: string) =>
      setDoc(doc(db, `estates/${estateId}/members/${uid}`), { uid, role, email: `${uid}@example.com`, displayName: uid })
    await member('portia', 'admin', 'estateAdmin')
    for (const uid of ['alice', 'bob', 'carol']) await member('portia', uid, 'member')
    await member('other', 'olga', 'estateAdmin')
    await setDoc(doc(db, 'estates/portia/familyGroups/smith'), { name: 'Smith' })
  })
})

const dbAs = (uid: string) => env.authenticatedContext(uid).firestore() as unknown as Firestore
const store = (uid: string, estateId = 'portia') => ({ db: dbAs(uid), estateId })

describe('assigning Family Groups', () => {
  it("an Estate Admin creates \"Jane's family\" and assigns three Members to it", async () => {
    const id = await createFamilyGroup(store('admin'), "Jane's family")
    for (const uid of ['alice', 'bob', 'carol']) await setMemberFamilyGroup(store('admin'), uid, id)
    for (const uid of ['alice', 'bob', 'carol']) expect(await readGroup(uid)).toBe(id)
  })

  it('an Estate Admin moves a Member to another group, or to none', async () => {
    await setMemberFamilyGroup(store('admin'), 'alice', 'smith')
    const jones = await createFamilyGroup(store('admin'), 'Jones')
    await setMemberFamilyGroup(store('admin'), 'alice', jones)
    expect(await readGroup('alice')).toBe(jones)
    await setMemberFamilyGroup(store('admin'), 'alice', null)
    expect(await readGroup('alice')).toBeNull()
  })

  it("Members can't assign groups, not even their own", async () => {
    await assertFails(setMemberFamilyGroup(store('alice'), 'alice', 'smith'))
    await assertFails(setMemberFamilyGroup(store('alice'), 'bob', 'smith'))
  })

  it("an Estate Admin of another Estate can't assign groups here", async () => {
    await assertFails(setMemberFamilyGroup(store('olga'), 'alice', 'smith'))
  })

  it("the familyGroupId path can't change roles or other fields", async () => {
    const members = (uid: string) => doc(dbAs(uid), 'estates/portia/members/alice')
    await assertFails(updateDoc(members('alice'), { familyGroupId: 'smith', role: 'estateAdmin' }))
    await assertFails(updateDoc(members('admin'), { familyGroupId: 'smith', role: 'estateAdmin' }))
    await assertFails(updateDoc(members('admin'), { role: 'estateAdmin' }))
    await assertFails(updateDoc(members('admin'), { email: 'x@example.com' }))
  })

  it("a Member can't be put in a group that doesn't exist", async () => {
    await assertFails(setMemberFamilyGroup(store('admin'), 'alice', 'nope'))
    await assertFails(updateDoc(doc(dbAs('admin'), 'estates/portia/members/alice'), { familyGroupId: 42 }))
  })
})

describe('naming Family Groups', () => {
  it('an Estate Admin renames a group; Members only see it', async () => {
    await renameFamilyGroup(store('admin'), 'smith', '  The Smiths ')
    const snap = await getDoc(doc(dbAs('alice'), 'estates/portia/familyGroups/smith'))
    expect(snap.get('name')).toBe('The Smiths')
    await assertFails(renameFamilyGroup(store('alice'), 'smith', 'Mine'))
    await assertFails(createFamilyGroup(store('alice'), 'Mine'))
  })

  it('refuses blank and duplicate names (case- and space-insensitive)', async () => {
    await expect(createFamilyGroup(store('admin'), '  ')).rejects.toThrow('A name is required.')
    await expect(createFamilyGroup(store('admin'), ' smith ')).rejects.toThrow('"Smith" is already a Family Group.')
    const jones = await createFamilyGroup(store('admin'), 'Jones')
    await expect(renameFamilyGroup(store('admin'), jones, 'SMITH')).rejects.toThrow('"Smith" is already a Family Group.')
    await renameFamilyGroup(store('admin'), 'smith', 'smith')
  })

  it('rules refuse a group without a non-empty name', async () => {
    await assertFails(setDoc(doc(dbAs('admin'), 'estates/portia/familyGroups/x'), { name: '' }))
    await assertFails(setDoc(doc(dbAs('admin'), 'estates/portia/familyGroups/x'), { name: 'X', extra: 1 }))
  })
})

describe('deleting Family Groups', () => {
  it('deleting a group that has received no Items makes its Members ungrouped', async () => {
    await setMemberFamilyGroup(store('admin'), 'alice', 'smith')
    await setMemberFamilyGroup(store('admin'), 'bob', 'smith')
    const jones = await createFamilyGroup(store('admin'), 'Jones')
    await setMemberFamilyGroup(store('admin'), 'carol', jones)
    await deleteFamilyGroup(store('admin'), 'smith')
    expect(await readGroup('alice')).toBeNull()
    expect(await readGroup('bob')).toBeNull()
    expect(await readGroup('carol')).toBe(jones)
    expect((await getDoc(doc(dbAs('admin'), 'estates/portia/familyGroups/smith'))).exists()).toBe(false)
  })

  it("a group that is a Recipient can't be deleted (\"Recipient of N Items\")", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore()
      const item = (id: string, recipients: string[]) =>
        setDoc(doc(db, `estates/portia/items/${id}`), { number: 1, title: id, distributionStatus: 'given', recipientFamilyGroupIds: recipients })
      await item('item1', ['smith'])
      await item('item2', ['smith', 'jones'])
      await item('item3', ['jones'])
    })
    expect(await countItemsReceivedBy(store('admin'), 'smith')).toBe(2)
    const err = await deleteFamilyGroup(store('admin'), 'smith').catch((e: unknown) => e)
    expect(err).toBeInstanceOf(FamilyGroupIsRecipientError)
    expect((err as Error).message).toBe('Recipient of 2 Items')
    expect((await getDoc(doc(dbAs('admin'), 'estates/portia/familyGroups/smith'))).exists()).toBe(true)
  })

  it("Members can't delete groups", async () => {
    await assertFails(deleteFamilyGroup(store('alice'), 'smith'))
  })
})

async function readGroup(uid: string): Promise<string | null> {
  let value: string | null = null
  await env.withSecurityRulesDisabled(async (ctx) => {
    const snap = await getDoc(doc(ctx.firestore(), `estates/portia/members/${uid}`))
    value = (snap.get('familyGroupId') as string | null | undefined) ?? null
  })
  return value
}

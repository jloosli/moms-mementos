import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import {
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore'

// Seed data follows the shapes of an Estate in production (see #23).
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
    const estate = (id: string, interestsOpen = true) =>
      setDoc(doc(db, `estates/${id}`), { name: id, slug: id, interestsOpen, itemCounter: 1, createdAt: new Date() })
    await estate('portia')
    await estate('closed', false)
    await estate('other')
    const member = (estateId: string, uid: string, role: string) =>
      setDoc(doc(db, `estates/${estateId}/members/${uid}`), { uid, role, email: `${uid}@example.com`, displayName: uid })
    await member('portia', 'admin', 'estateAdmin')
    await member('portia', 'alice', 'member')
    await member('portia', 'bob', 'member')
    await member('closed', 'alice', 'member')
    await member('closed', 'admin', 'estateAdmin')
    await member('other', 'olga', 'estateAdmin')
    for (const id of ['portia', 'closed', 'other']) {
      await setDoc(doc(db, `estates/${id}/items/item1`), { number: 1, title: 'Teapot', photos: [], categoryId: null, locationId: null, description: '', createdAt: new Date(), distributionStatus: 'undecided', recipientFamilyGroupIds: [] })
    }
    await setDoc(doc(db, 'estates/portia/categories/kitchen'), { name: 'Kitchen' })
    await setDoc(doc(db, 'estates/portia/locations/attic'), { name: 'Attic' })
    await setDoc(doc(db, 'estates/portia/familyGroups/smith'), { name: 'Smith' })
    await setDoc(doc(db, 'estates/portia/invites/new@example.com'), { email: 'new@example.com', role: 'member', invitedBy: 'admin', createdAt: new Date() })
    await setDoc(doc(db, 'estates/portia/interests/alice_item1'), { uid: 'alice', itemId: 'item1', email: 'alice@example.com', displayName: 'alice', createdAt: new Date() })
    await setDoc(doc(db, 'estates/closed/interests/alice_item1'), { uid: 'alice', itemId: 'item1', email: 'alice@example.com', displayName: 'alice', createdAt: new Date() })
    await setDoc(doc(db, 'users/alice'), { email: 'alice@example.com', displayName: 'alice' })
    // Old pre-Estate data, still present until the cut-over deletes it.
    await setDoc(doc(db, 'items/old1'), { title: 'Old' })
    await setDoc(doc(db, 'interests/old1'), { userId: 'alice', itemId: 'old1' })
  })
})

const as = (uid: string) => env.authenticatedContext(uid).firestore()
const anon = () => env.unauthenticatedContext().firestore()
const newItem = (number: number, extra: Record<string, unknown> = {}) => ({
  number,
  title: 'Clock',
  photos: [],
  categoryId: null,
  locationId: null,
  description: '',
  createdAt: serverTimestamp(),
  distributionStatus: 'undecided',
  recipientFamilyGroupIds: [],
  ...extra,
})
/** Creates an Item the way the app does: bump the Estate counter in the same write. */
const createItem = (
  db: ReturnType<typeof as>,
  id: string,
  number: number,
  counter = number,
  extra: Record<string, unknown> = {},
) => {
  const batch = writeBatch(db)
  batch.update(doc(db, 'estates/portia'), { itemCounter: counter })
  batch.set(doc(db, `estates/portia/items/${id}`), newItem(number, extra))
  return batch.commit()
}
const interest = (uid: string, itemId = 'item1') => ({
  uid,
  itemId,
  email: `${uid}@example.com`,
  displayName: uid,
  createdAt: serverTimestamp(),
})

describe('estate doc', () => {
  it('can be read by its Members', async () => {
    await assertSucceeds(getDoc(doc(as('alice'), 'estates/portia')))
  })

  it('cannot be read by outsiders or when signed out', async () => {
    await assertFails(getDoc(doc(as('olga'), 'estates/portia')))
    await assertFails(getDoc(doc(anon(), 'estates/portia')))
  })

  it('settings can be changed by an Estate Admin', async () => {
    await assertSucceeds(
      updateDoc(doc(as('admin'), 'estates/portia'), { name: 'Portia L', welcomeNote: 'Hi', interestsOpen: false }),
    )
  })

  it('slug cannot be changed, even by an Estate Admin', async () => {
    await assertFails(updateDoc(doc(as('admin'), 'estates/portia'), { slug: 'new' }))
  })

  it('cannot be changed by a Member: not the name, welcome note, Interests switch or slug', async () => {
    const db = as('alice')
    await assertFails(updateDoc(doc(db, 'estates/portia'), { name: 'Mine' }))
    await assertFails(updateDoc(doc(db, 'estates/portia'), { welcomeNote: 'Hi' }))
    await assertFails(updateDoc(doc(db, 'estates/portia'), { interestsOpen: false }))
    await assertFails(updateDoc(doc(db, 'estates/closed'), { interestsOpen: true }))
    await assertFails(updateDoc(doc(db, 'estates/portia'), { slug: 'mine' }))
  })

  it('settings must be well-formed', async () => {
    const db = as('admin')
    await assertFails(updateDoc(doc(db, 'estates/portia'), { name: '' }))
    await assertFails(updateDoc(doc(db, 'estates/portia'), { name: 42 }))
    await assertFails(updateDoc(doc(db, 'estates/portia'), { name: 'x'.repeat(201) }))
    await assertFails(updateDoc(doc(db, 'estates/portia'), { welcomeNote: 7 }))
    await assertFails(updateDoc(doc(db, 'estates/portia'), { welcomeNote: 'x'.repeat(5001) }))
    await assertFails(updateDoc(doc(db, 'estates/portia'), { interestsOpen: 'no' }))
    await assertSucceeds(updateDoc(doc(db, 'estates/portia'), { welcomeNote: '' }))
  })

  it('cannot be created or deleted from the client', async () => {
    await assertFails(setDoc(doc(as('alice'), 'estates/new'), { name: 'New', slug: 'new' }))
    await assertFails(deleteDoc(doc(as('admin'), 'estates/portia')))
  })
})

describe('items and lists', () => {
  const paths = ['items/item1', 'categories/kitchen', 'locations/attic', 'familyGroups/smith']

  it('can be read by Members', async () => {
    for (const p of paths) await assertSucceeds(getDoc(doc(as('alice'), `estates/portia/${p}`)))
    await assertSucceeds(getDocs(collection(as('alice'), 'estates/portia/items')))
  })

  it('cannot be read by outsiders', async () => {
    for (const p of paths) await assertFails(getDoc(doc(as('olga'), `estates/portia/${p}`)))
    await assertFails(getDocs(collection(as('olga'), 'estates/portia/items')))
  })

  it('can be written by an Estate Admin', async () => {
    const db = as('admin')
    await assertSucceeds(createItem(db, 'item2', 2))
    await assertSucceeds(updateDoc(doc(db, 'estates/portia/items/item1'), { distributionStatus: 'given', recipientFamilyGroupIds: ['smith'] }))
    await assertSucceeds(setDoc(doc(db, 'estates/portia/categories/books'), { name: 'Books' }))
    await assertSucceeds(setDoc(doc(db, 'estates/portia/locations/den'), { name: 'Den' }))
    await assertSucceeds(setDoc(doc(db, 'estates/portia/familyGroups/jones'), { name: 'Jones' }))
    await assertSucceeds(deleteDoc(doc(db, 'estates/portia/items/item1')))
  })

  it('cannot be written by a Member', async () => {
    const db = as('alice')
    await assertFails(setDoc(doc(db, 'estates/portia/items/item2'), { number: 2, title: 'Clock' }))
    await assertFails(updateDoc(doc(db, 'estates/portia/items/item1'), { title: 'Mine' }))
    await assertFails(createItem(db, 'item2', 2))
    await assertFails(deleteDoc(doc(db, 'estates/portia/items/item1')))
    await assertFails(setDoc(doc(db, 'estates/portia/categories/books'), { name: 'Books' }))
    await assertFails(updateDoc(doc(db, 'estates/portia/categories/kitchen'), { name: 'Cooking' }))
    await assertFails(deleteDoc(doc(db, 'estates/portia/categories/kitchen')))
    await assertFails(setDoc(doc(db, 'estates/portia/locations/den'), { name: 'Den' }))
    await assertFails(updateDoc(doc(db, 'estates/portia/locations/attic'), { name: 'Loft' }))
    await assertFails(deleteDoc(doc(db, 'estates/portia/locations/attic')))
    await assertFails(setDoc(doc(db, 'estates/portia/familyGroups/jones'), { name: 'Jones' }))
  })

  it("cannot be written by another Estate's Estate Admin", async () => {
    await assertFails(createItem(as('olga'), 'item2', 2))
  })
})

describe('Item numbers', () => {
  it('come from the Estate counter, bumped in the same write', async () => {
    await assertSucceeds(createItem(as('admin'), 'item2', 2))
  })

  it('cannot be taken without bumping the counter', async () => {
    await assertFails(setDoc(doc(as('admin'), 'estates/portia/items/item2'), newItem(2)))
  })

  it('are never reused', async () => {
    await assertFails(createItem(as('admin'), 'item2', 1, 2))
  })

  it('let several Items be numbered in one write', async () => {
    const db = as('admin')
    const batch = writeBatch(db)
    batch.update(doc(db, 'estates/portia'), { itemCounter: 3 })
    batch.set(doc(db, 'estates/portia/items/item2'), newItem(2))
    batch.set(doc(db, 'estates/portia/items/item3'), newItem(3))
    await assertSucceeds(batch.commit())
  })

  it('the counter never goes down', async () => {
    await assertFails(updateDoc(doc(as('admin'), 'estates/portia'), { itemCounter: 0 }))
  })

  it("cannot be changed on an existing Item", async () => {
    await assertFails(updateDoc(doc(as('admin'), 'estates/portia/items/item1'), { number: 7 }))
    await assertSucceeds(updateDoc(doc(as('admin'), 'estates/portia/items/item1'), { title: 'Big teapot' }))
  })

  it('an Item needs a title', async () => {
    await assertFails(createItem(as('admin'), 'item2', 2, 2, { title: '' }))
    await assertFails(updateDoc(doc(as('admin'), 'estates/portia/items/item1'), { title: '  ' }))
  })
})

describe('deleting an Item', () => {
  it("an Estate Admin deletes the Item and its Interests together", async () => {
    const db = as('admin')
    const batch = writeBatch(db)
    batch.delete(doc(db, 'estates/portia/items/item1'))
    batch.delete(doc(db, 'estates/portia/interests/alice_item1'))
    await assertSucceeds(batch.commit())
  })

  it("an Estate Admin can clear Interests left on an Item that is gone", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'estates/portia/interests/alice_gone'), { uid: 'alice', itemId: 'gone' })
    })
    await assertSucceeds(deleteDoc(doc(as('admin'), 'estates/portia/interests/alice_gone')))
  })

  it("still succeeds when a Member removed one of its Interests mid-delete", async () => {
    const db = as('admin')
    const batch = writeBatch(db)
    batch.delete(doc(db, 'estates/portia/items/item1'))
    batch.delete(doc(db, 'estates/portia/interests/alice_item1'))
    batch.delete(doc(db, 'estates/portia/interests/bob_item1'))
    await assertSucceeds(batch.commit())
  })

  it("a Member cannot delete an Interest that isn't there", async () => {
    await assertFails(deleteDoc(doc(as('bob'), 'estates/portia/interests/carol_item1')))
  })

  it("a Member cannot delete others' Interests that way", async () => {
    const db = as('bob')
    const batch = writeBatch(db)
    batch.delete(doc(db, 'estates/portia/items/item1'))
    batch.delete(doc(db, 'estates/portia/interests/alice_item1'))
    await assertFails(batch.commit())
  })
})

describe('invites', () => {
  it('can be read, created and deleted by an Estate Admin', async () => {
    await assertSucceeds(getDocs(collection(as('admin'), 'estates/portia/invites')))
    await assertSucceeds(
      setDoc(doc(as('admin'), 'estates/portia/invites/x@example.com'), { email: 'x@example.com', role: 'member', invitedBy: 'admin', createdAt: serverTimestamp() }),
    )
    await assertSucceeds(deleteDoc(doc(as('admin'), 'estates/portia/invites/new@example.com')))
  })

  it('cannot be read or written by a Member', async () => {
    await assertFails(getDoc(doc(as('alice'), 'estates/portia/invites/new@example.com')))
    await assertFails(
      setDoc(doc(as('alice'), 'estates/portia/invites/x@example.com'), { email: 'x@example.com', role: 'estateAdmin', invitedBy: 'alice', createdAt: serverTimestamp() }),
    )
  })
})

describe('member records', () => {
  it('a Member can read their own but not others', async () => {
    await assertSucceeds(getDoc(doc(as('alice'), 'estates/portia/members/alice')))
    await assertFails(getDoc(doc(as('alice'), 'estates/portia/members/bob')))
    await assertFails(getDocs(collection(as('alice'), 'estates/portia/members')))
  })

  it('an Estate Admin can read every member record in their Estate', async () => {
    await assertSucceeds(getDocs(collection(as('admin'), 'estates/portia/members')))
    await assertFails(getDocs(collection(as('admin'), 'estates/other/members')))
  })

  it('anyone signed in can find their own member records across Estates', async () => {
    await assertSucceeds(getDocs(query(collectionGroup(as('alice'), 'members'), where('uid', '==', 'alice'))))
    await assertSucceeds(getDocs(query(collectionGroup(as('stranger'), 'members'), where('uid', '==', 'stranger'))))
  })

  it("nobody can list other people's member records across Estates", async () => {
    await assertFails(getDocs(collectionGroup(as('alice'), 'members')))
    await assertFails(getDocs(query(collectionGroup(as('alice'), 'members'), where('uid', '==', 'bob'))))
  })

  it('cannot be written from the client, even by an Estate Admin', async () => {
    await assertFails(setDoc(doc(as('stranger'), 'estates/portia/members/stranger'), { uid: 'stranger', role: 'member' }))
    await assertFails(updateDoc(doc(as('alice'), 'estates/portia/members/alice'), { role: 'estateAdmin' }))
    await assertFails(updateDoc(doc(as('admin'), 'estates/portia/members/alice'), { role: 'estateAdmin' }))
    await assertFails(setDoc(doc(as('admin'), 'estates/portia/members/carol'), { uid: 'carol', role: 'member' }))
    await assertFails(deleteDoc(doc(as('admin'), 'estates/portia/members/bob')))
    await assertFails(deleteDoc(doc(as('alice'), 'estates/portia/members/alice')))
  })
})

describe('interests', () => {
  it('a Member can read only their own', async () => {
    await assertSucceeds(getDoc(doc(as('alice'), 'estates/portia/interests/alice_item1')))
    await assertFails(getDoc(doc(as('bob'), 'estates/portia/interests/alice_item1')))
    await assertSucceeds(getDocs(query(collection(as('bob'), 'estates/portia/interests'), where('uid', '==', 'bob'))))
    await assertFails(getDocs(collection(as('bob'), 'estates/portia/interests')))
  })

  it('an Estate Admin can read all of them in their Estate', async () => {
    await assertSucceeds(getDocs(collection(as('admin'), 'estates/portia/interests')))
    await assertFails(getDocs(collection(as('olga'), 'estates/portia/interests')))
  })

  it('a Member can create their own while Interests are open', async () => {
    await assertSucceeds(setDoc(doc(as('bob'), 'estates/portia/interests/bob_item1'), interest('bob')))
  })

  it("cannot be created for someone else or under someone else's ID", async () => {
    await assertFails(setDoc(doc(as('bob'), 'estates/portia/interests/alice_item2'), interest('alice', 'item2')))
    await assertFails(setDoc(doc(as('bob'), 'estates/portia/interests/alice_item2'), interest('bob', 'item2')))
    await assertFails(setDoc(doc(as('admin'), 'estates/portia/interests/bob_item1'), interest('bob')))
  })

  it('cannot be created by an outsider', async () => {
    await assertFails(setDoc(doc(as('olga'), 'estates/portia/interests/olga_item1'), interest('olga')))
  })

  it('cannot be created for an Item that does not exist', async () => {
    await assertFails(setDoc(doc(as('bob'), 'estates/portia/interests/bob_nope'), interest('bob', 'nope')))
  })

  it('cannot be created or deleted while Interests are closed', async () => {
    await assertFails(setDoc(doc(as('alice'), 'estates/closed/interests/alice_item2'), interest('alice', 'item2')))
    await assertFails(deleteDoc(doc(as('alice'), 'estates/closed/interests/alice_item1')))
  })

  it('can be deleted only by their owner', async () => {
    await assertFails(deleteDoc(doc(as('bob'), 'estates/portia/interests/alice_item1')))
    await assertFails(deleteDoc(doc(as('admin'), 'estates/portia/interests/alice_item1')))
    await assertSucceeds(deleteDoc(doc(as('alice'), 'estates/portia/interests/alice_item1')))
  })

  it('cannot be updated', async () => {
    await assertFails(updateDoc(doc(as('alice'), 'estates/portia/interests/alice_item1'), { itemId: 'item2' }))
  })
})

describe('users', () => {
  it('can read and update their own profile but not others', async () => {
    await assertSucceeds(getDoc(doc(as('alice'), 'users/alice')))
    await assertSucceeds(updateDoc(doc(as('alice'), 'users/alice'), { displayName: 'Alice' }))
    await assertFails(getDoc(doc(as('bob'), 'users/alice')))
    await assertFails(updateDoc(doc(as('bob'), 'users/alice'), { displayName: 'B' }))
  })

  it('can create their own profile without isAdmin', async () => {
    await assertSucceeds(setDoc(doc(as('carol'), 'users/carol'), { email: 'carol@example.com' }))
    await assertFails(setDoc(doc(as('carol'), 'users/dave'), { email: 'dave@example.com' }))
  })

  it('cannot carry isAdmin', async () => {
    await assertFails(setDoc(doc(as('carol'), 'users/carol'), { email: 'c@example.com', isAdmin: false }))
    await assertFails(updateDoc(doc(as('alice'), 'users/alice'), { isAdmin: true }))
  })
})

describe('old top-level collections', () => {
  it('are closed', async () => {
    await assertFails(getDoc(doc(as('alice'), 'items/old1')))
    await assertFails(getDoc(doc(as('alice'), 'interests/old1')))
    await assertFails(setDoc(doc(as('alice'), 'interests/new'), { userId: 'alice', itemId: 'old1' }))
  })
})

describe('the Interests switch', () => {
  it('once an Estate Admin closes Interests, Members can no longer add or remove them', async () => {
    await assertSucceeds(updateDoc(doc(as('admin'), 'estates/portia'), { interestsOpen: false }))
    await assertFails(setDoc(doc(as('bob'), 'estates/portia/interests/bob_item1'), interest('bob')))
    await assertFails(deleteDoc(doc(as('alice'), 'estates/portia/interests/alice_item1')))
  })

  it('reopening Interests lets Members add and remove them again', async () => {
    await assertSucceeds(updateDoc(doc(as('admin'), 'estates/closed'), { interestsOpen: true }))
    await assertSucceeds(deleteDoc(doc(as('alice'), 'estates/closed/interests/alice_item1')))
    await assertSucceeds(setDoc(doc(as('alice'), 'estates/closed/interests/alice_item1'), interest('alice')))
  })

  it('Estate Admins can still add and edit Items while Interests are closed', async () => {
    const db = as('admin')
    const batch = writeBatch(db)
    batch.update(doc(db, 'estates/closed'), { itemCounter: 2 })
    batch.set(doc(db, 'estates/closed/items/item2'), newItem(2))
    await assertSucceeds(batch.commit())
    await assertSucceeds(updateDoc(doc(db, 'estates/closed/items/item1'), { title: 'Teapot (chipped)' }))
  })

  it('Estate Admins cannot register their own Interests while closed either', async () => {
    await assertFails(setDoc(doc(as('admin'), 'estates/closed/interests/admin_item1'), interest('admin')))
  })
})

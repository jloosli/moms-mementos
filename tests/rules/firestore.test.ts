import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import { deleteDoc, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore'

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
    await setDoc(doc(db, 'users/admin'), { email: 'admin@example.com', isAdmin: true })
    await setDoc(doc(db, 'users/alice'), { email: 'alice@example.com', isAdmin: false })
    await setDoc(doc(db, 'users/bob'), { email: 'bob@example.com' })
    await setDoc(doc(db, 'items/item1'), { title: 'Teapot' })
    await setDoc(doc(db, 'interests/alice_item1'), { userId: 'alice', itemId: 'item1' })
  })
})

const as = (uid: string) => env.authenticatedContext(uid).firestore()
const anon = () => env.unauthenticatedContext().firestore()

describe('items', () => {
  it('can be read by any signed-in user', async () => {
    await assertSucceeds(getDoc(doc(as('bob'), 'items/item1')))
  })

  it('cannot be read when signed out', async () => {
    await assertFails(getDoc(doc(anon(), 'items/item1')))
  })

  it('can be written by an admin', async () => {
    await assertSucceeds(setDoc(doc(as('admin'), 'items/item2'), { title: 'Clock' }))
    await assertSucceeds(updateDoc(doc(as('admin'), 'items/item1'), { title: 'Kettle' }))
    await assertSucceeds(deleteDoc(doc(as('admin'), 'items/item1')))
  })

  it('cannot be written by a non-admin', async () => {
    await assertFails(setDoc(doc(as('alice'), 'items/item2'), { title: 'Clock' }))
    await assertFails(updateDoc(doc(as('bob'), 'items/item1'), { title: 'Kettle' }))
    await assertFails(deleteDoc(doc(as('alice'), 'items/item1')))
  })
})

describe('interests', () => {
  it('can be read by their owner', async () => {
    await assertSucceeds(getDoc(doc(as('alice'), 'interests/alice_item1')))
  })

  it("cannot be read by another user", async () => {
    await assertFails(getDoc(doc(as('bob'), 'interests/alice_item1')))
  })

  it('can be read by an admin', async () => {
    await assertSucceeds(getDoc(doc(as('admin'), 'interests/alice_item1')))
  })

  it('can be created only for yourself', async () => {
    await assertSucceeds(
      setDoc(doc(as('bob'), 'interests/bob_item1'), { userId: 'bob', itemId: 'item1' }),
    )
    await assertFails(
      setDoc(doc(as('bob'), 'interests/x_item1'), { userId: 'alice', itemId: 'item1' }),
    )
  })

  it('can be deleted only by their owner', async () => {
    await assertFails(deleteDoc(doc(as('bob'), 'interests/alice_item1')))
    await assertSucceeds(deleteDoc(doc(as('alice'), 'interests/alice_item1')))
  })

  it('cannot be updated', async () => {
    await assertFails(updateDoc(doc(as('alice'), 'interests/alice_item1'), { itemId: 'item2' }))
  })
})

describe('users', () => {
  it('can read their own profile but not others', async () => {
    await assertSucceeds(getDoc(doc(as('alice'), 'users/alice')))
    await assertFails(getDoc(doc(as('alice'), 'users/bob')))
  })

  it('can be read by an admin', async () => {
    await assertSucceeds(getDoc(doc(as('admin'), 'users/alice')))
  })

  it('can update their own profile', async () => {
    await assertSucceeds(updateDoc(doc(as('alice'), 'users/alice'), { displayName: 'Alice' }))
    await assertFails(updateDoc(doc(as('alice'), 'users/bob'), { displayName: 'Bob' }))
  })

  it('cannot self-grant isAdmin on update', async () => {
    await assertFails(updateDoc(doc(as('alice'), 'users/alice'), { isAdmin: true }))
    await assertFails(updateDoc(doc(as('bob'), 'users/bob'), { isAdmin: true }))
  })

  it('can create their own profile as a non-admin', async () => {
    await assertSucceeds(
      setDoc(doc(as('carol'), 'users/carol'), { email: 'carol@example.com', isAdmin: false }),
    )
    await assertFails(setDoc(doc(as('carol'), 'users/dave'), { email: 'dave@example.com' }))
  })

  it('cannot self-grant isAdmin on create', async () => {
    await assertFails(
      setDoc(doc(as('carol'), 'users/carol'), { email: 'carol@example.com', isAdmin: true }),
    )
  })
})

import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import { doc, setDoc } from 'firebase/firestore'
import { deleteObject, getBytes, ref, uploadString } from 'firebase/storage'

let env: RulesTestEnvironment

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-moms-mementos',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
    storage: { rules: readFileSync('storage.rules', 'utf8') },
  })
})

afterAll(async () => {
  await env?.cleanup()
})

const photo = 'estates/portia/items/item1/photo.jpg'

beforeEach(async () => {
  await env.clearStorage()
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    await setDoc(doc(db, 'estates/portia'), { name: 'Portia', slug: 'portia', interestsOpen: true })
    await setDoc(doc(db, 'estates/portia/members/admin'), { uid: 'admin', role: 'estateAdmin' })
    await setDoc(doc(db, 'estates/portia/members/alice'), { uid: 'alice', role: 'member' })
    await setDoc(doc(db, 'estates/other/members/olga'), { uid: 'olga', role: 'estateAdmin' })
    await uploadString(ref(ctx.storage(), photo), 'photo', 'raw', { contentType: 'image/jpeg' })
    await uploadString(ref(ctx.storage(), 'items/old1/photo.jpg'), 'photo')
  })
})

const storageAs = (uid: string) => env.authenticatedContext(uid).storage()
const jpeg = { contentType: 'image/jpeg' }

describe('item photos', () => {
  it('can be read by Members of the Estate', async () => {
    await assertSucceeds(getBytes(ref(storageAs('alice'), photo)))
    await assertSucceeds(getBytes(ref(storageAs('admin'), photo)))
  })

  it('cannot be read by outsiders or when signed out', async () => {
    await assertFails(getBytes(ref(storageAs('olga'), photo)))
    await assertFails(getBytes(ref(env.unauthenticatedContext().storage(), photo)))
  })

  it('can be uploaded and deleted by an Estate Admin', async () => {
    await assertSucceeds(uploadString(ref(storageAs('admin'), 'estates/portia/items/item1/new.jpg'), 'x', 'raw', jpeg))
    await assertSucceeds(deleteObject(ref(storageAs('admin'), photo)))
  })

  it('only images can be uploaded', async () => {
    await assertFails(
      uploadString(ref(storageAs('admin'), 'estates/portia/items/item1/a.txt'), 'x', 'raw', { contentType: 'text/plain' }),
    )
  })

  it('cannot be uploaded or deleted by a Member or another Estate Admin', async () => {
    await assertFails(uploadString(ref(storageAs('alice'), 'estates/portia/items/item1/new.jpg'), 'x', 'raw', jpeg))
    await assertFails(deleteObject(ref(storageAs('alice'), photo)))
    await assertFails(uploadString(ref(storageAs('olga'), 'estates/portia/items/item1/new.jpg'), 'x', 'raw', jpeg))
  })
})

describe('other paths', () => {
  it('are closed, including the old public items/ folder', async () => {
    await assertFails(getBytes(ref(storageAs('alice'), 'items/old1/photo.jpg')))
    await assertFails(uploadString(ref(storageAs('admin'), 'other/file.txt'), 'x'))
  })
})

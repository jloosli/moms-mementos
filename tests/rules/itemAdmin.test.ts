import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { collection, doc, getDoc, getDocs, setDoc, type Firestore } from 'firebase/firestore'
import { getBytes, listAll, ref, type FirebaseStorage, type StorageReference } from 'firebase/storage'
import {
  addListEntry,
  countItemInterests,
  createItem,
  createItems,
  deleteItem,
  removeListEntry,
  renameListEntry,
  updateItem,
  ItemPhotosChangedError,
  type ItemStore,
} from '../../src/lib/itemAdmin'

// The in-app Item management module, run against the emulators with the
// real rules, as an Estate Admin and checked as a Member.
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

beforeEach(async () => {
  await env.clearFirestore()
  await env.clearStorage()
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    await setDoc(doc(db, 'estates/portia'), { name: 'Portia', slug: 'portia', interestsOpen: true, itemCounter: 4, createdAt: new Date() })
    await setDoc(doc(db, 'estates/portia/members/admin'), { uid: 'admin', role: 'estateAdmin' })
    await setDoc(doc(db, 'estates/portia/members/alice'), { uid: 'alice', role: 'member' })
    await setDoc(doc(db, 'estates/portia/categories/kitchen'), { name: 'Kitchen' })
    await setDoc(doc(db, 'estates/portia/locations/attic'), { name: 'Attic' })
  })
})

const store = (uid: string): ItemStore => {
  const ctx = env.authenticatedContext(uid)
  return {
    db: ctx.firestore() as unknown as Firestore,
    storage: ctx.storage() as unknown as FirebaseStorage,
    estateId: 'portia',
  }
}
const jpeg = (text: string) => ({ blob: new Blob([text], { type: 'image/jpeg' }) })
const draft = (extra = {}) => ({
  title: 'Clock',
  description: 'Mantel clock',
  categoryId: 'kitchen',
  locationId: 'attic',
  photos: [jpeg('one'), jpeg('two'), jpeg('three')],
  ...extra,
})
const readAs = async (uid: string, path: string) => (await getDoc(doc(store(uid).db, path))).data()

describe('creating an Item', () => {
  it('a Member sees it at once with the next Item number and its three photos in order', async () => {
    const { id, number } = await createItem(store('admin'), draft())
    expect(number).toBe(5)

    const item = await readAs('alice', `estates/portia/items/${id}`)
    expect(item).toMatchObject({ number: 5, title: 'Clock', description: 'Mantel clock', categoryId: 'kitchen', locationId: 'attic' })
    expect(item?.photos).toHaveLength(3)
    const bytes = await Promise.all(
      item!.photos.map(async (p: { path: string; url: string }) => {
        expect(p.path).toMatch(new RegExp(`^estates/portia/items/${id}/[^/]+$`))
        expect(p.url).toMatch(/^http/)
        return new TextDecoder().decode(await getBytes(ref(store('alice').storage, p.path)))
      }),
    )
    expect(bytes).toEqual(['one', 'two', 'three'])
    expect((await readAs('alice', 'estates/portia'))?.itemCounter).toBe(5)
  })
})

describe('batch add', () => {
  const titles = ['Clock', 'Vase', 'Lamp', 'Pan', 'Rug', 'Chair', 'Quilt', 'Mirror', 'Book']

  it('creates all the Items together, numbered consecutively in row order, each with its photos', async () => {
    const drafts = titles.map((title, i) => draft({ title, description: '', photos: i === 1 ? [jpeg('p2'), jpeg('p5')] : [jpeg(title)] }))
    const created = await createItems(store('admin'), drafts)

    expect(created.map((c) => c.number)).toEqual([5, 6, 7, 8, 9, 10, 11, 12, 13])
    const items = await Promise.all(created.map(({ id }) => readAs('alice', `estates/portia/items/${id}`)))
    expect(items.map((i) => [i?.number, i?.title])).toEqual(titles.map((t, i) => [i + 5, t]))
    expect(items[1]?.photos).toHaveLength(2)
    const second = await Promise.all(items[1]!.photos.map(async (p: { path: string }) =>
      new TextDecoder().decode(await getBytes(ref(store('alice').storage, p.path)))))
    expect(second).toEqual(['p2', 'p5'])
    expect((await readAs('alice', 'estates/portia'))?.itemCounter).toBe(13)
  })

  it('saves nothing when any row lacks a title', async () => {
    const drafts = [draft({ title: 'Clock', photos: [jpeg('a')] }), draft({ title: ' ', photos: [jpeg('b')] })]
    await expect(createItems(store('admin'), drafts)).rejects.toThrow(/title/)
    const items = await getDocs(collection(store('admin').db, 'estates/portia/items'))
    expect(items.size).toBe(0)
    expect((await readAs('admin', 'estates/portia'))?.itemCounter).toBe(4)
  })

  it('a Member cannot batch add', async () => {
    await expect(createItems(store('alice'), [draft({ photos: [] }), draft({ photos: [] })])).rejects.toThrow()
    expect((await readAs('alice', 'estates/portia'))?.itemCounter).toBe(4)
  })
})

describe('deleting an Item', () => {
  const seedInterest = (uid: string, itemId: string) =>
    env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), `estates/portia/interests/${uid}_${itemId}`), { uid, itemId, email: '', displayName: uid, createdAt: new Date() })
    })

  it('states the Interest count, then removes the Item, its Interests and its photos', async () => {
    const { id } = await createItem(store('admin'), draft())
    const other = await createItem(store('admin'), draft({ title: 'Lamp', photos: [] }))
    await seedInterest('alice', id)
    await seedInterest('bob', id)
    await seedInterest('alice', other.id)
    const photos = (await readAs('admin', `estates/portia/items/${id}`))!.photos

    expect(await countItemInterests(store('admin'), id)).toBe(2)
    await deleteItem(store('admin'), { id, photos })

    expect(await readAs('admin', `estates/portia/items/${id}`)).toBeUndefined()
    const left = await getDocs(collection(store('admin').db, 'estates/portia/interests'))
    expect(left.docs.map((d) => d.id)).toEqual([`alice_${other.id}`])
    for (const p of photos) {
      await expect(getBytes(ref(store('admin').storage, p.path))).rejects.toMatchObject({ code: 'storage/object-not-found' })
    }
  })

  it('never reuses its number', async () => {
    const first = await createItem(store('admin'), draft({ photos: [] }))
    await deleteItem(store('admin'), { id: first.id, photos: [] })
    const next = await createItem(store('admin'), draft({ photos: [] }))
    expect([first.number, next.number]).toEqual([5, 6])
  })
})

const refused = () => ({ blob: new Blob(['not an image'], { type: 'text/plain' }) })
async function storedPaths(prefix: string): Promise<string[]> {
  let paths: string[] = []
  await env.withSecurityRulesDisabled(async (ctx) => {
    const walk = async (r: StorageReference): Promise<string[]> => {
      const res = await listAll(r)
      return [...res.items.map((i) => i.fullPath), ...(await Promise.all(res.prefixes.map(walk))).flat()]
    }
    paths = await walk(ref(ctx.storage() as unknown as FirebaseStorage, prefix))
  })
  return paths
}

describe('a photo upload that fails', () => {
  it('leaves no new photos behind when creating an Item', async () => {
    const before = await storedPaths('estates/portia/items')
    await expect(createItem(store('admin'), draft({ photos: [jpeg('one'), jpeg('two'), refused()] }))).rejects.toBeTruthy()
    expect(await storedPaths('estates/portia/items')).toEqual(before)
  })

  it('leaves no new photos behind when editing an Item, and keeps the saved ones', async () => {
    const { id } = await createItem(store('admin'), draft({ photos: [jpeg('one')] }))
    const before = (await readAs('admin', `estates/portia/items/${id}`))!
    await expect(
      updateItem(store('admin'), id, draft({ photos: [{ photo: before.photos[0] }, jpeg('two'), jpeg('three'), refused()] }), before.photos),
    ).rejects.toBeTruthy()
    expect(await storedPaths(`estates/portia/items/${id}`)).toEqual([before.photos[0].path])
  })
})

describe('editing an Item', () => {
  it('saves fields and photos added, removed and reordered, and deletes removed photos', async () => {
    const { id } = await createItem(store('admin'), draft())
    const before = (await readAs('admin', `estates/portia/items/${id}`))!
    const [one, two, three] = before.photos

    await updateItem(store('admin'), id, draft({
      title: 'Carriage clock',
      categoryId: null,
      photos: [{ photo: three }, jpeg('four'), { photo: one }],
    }), before.photos)

    const after = (await readAs('alice', `estates/portia/items/${id}`))!
    expect(after).toMatchObject({ number: 5, title: 'Carriage clock', categoryId: null, locationId: 'attic' })
    expect(after.photos[0]).toEqual(three)
    expect(after.photos[2]).toEqual(one)
    const added = new TextDecoder().decode(await getBytes(ref(store('alice').storage, after.photos[1].path)))
    expect(added).toBe('four')
    await expect(getBytes(ref(store('admin').storage, two.path))).rejects.toMatchObject({ code: 'storage/object-not-found' })
  })
})

describe('two Estate Admins editing one Item', () => {
  it("refuses a save whose photos are out of date, so a photo the other removed isn't restored", async () => {
    const { id } = await createItem(store('admin'), draft({ photos: [jpeg('one'), jpeg('two')] }))
    const opened = (await readAs('admin', `estates/portia/items/${id}`))!
    const [one, two] = opened.photos

    // The other Estate Admin removes photo two (its object is deleted)...
    await updateItem(store('admin'), id, draft({ photos: [{ photo: one }] }), opened.photos)
    // ...then the first saves the form they opened earlier, still showing it.
    await expect(
      updateItem(store('admin'), id, draft({ title: 'Stale', photos: [{ photo: one }, { photo: two }, jpeg('three')] }), opened.photos),
    ).rejects.toBeInstanceOf(ItemPhotosChangedError)

    const after = (await readAs('alice', `estates/portia/items/${id}`))!
    expect(after.title).toBe('Clock')
    expect(after.photos).toEqual([one])
    expect(await storedPaths(`estates/portia/items/${id}`)).toEqual([one.path])
  })
})

describe('a save whose photos already match what it writes', () => {
  it("isn't a conflict, e.g. a retry after its own commit, or the same change made by the other Estate Admin", async () => {
    const { id } = await createItem(store('admin'), draft({ photos: [jpeg('one'), jpeg('two')] }))
    const opened = (await readAs('admin', `estates/portia/items/${id}`))!
    const [one] = opened.photos
    await updateItem(store('admin'), id, draft({ photos: [{ photo: one }] }), opened.photos)

    await updateItem(store('admin'), id, draft({ title: 'Mantel clock', photos: [{ photo: one }] }), opened.photos)

    const after = (await readAs('alice', `estates/portia/items/${id}`))!
    expect(after.title).toBe('Mantel clock')
    expect(after.photos).toEqual([one])
  })
})

describe('Categories and Locations', () => {
  const nameOf = async (list: string, id: string) => (await readAs('alice', `estates/portia/${list}/${id}`))?.name

  it('adds an entry an Item can use', async () => {
    const id = await addListEntry(store('admin'), 'locations', '  Garage ')
    expect(await nameOf('locations', id)).toBe('Garage')
  })

  it('refuses an empty name or one already in the list', async () => {
    await expect(addListEntry(store('admin'), 'categories', ' ')).rejects.toThrow()
    await expect(addListEntry(store('admin'), 'categories', 'kitchen')).rejects.toThrow(/already/)
  })

  it('renaming a Category shows on every Item that uses it', async () => {
    const a = await createItem(store('admin'), draft({ photos: [] }))
    const b = await createItem(store('admin'), draft({ title: 'Pan', photos: [] }))
    await renameListEntry(store('admin'), 'categories', 'kitchen', 'Cooking')
    for (const { id } of [a, b]) {
      const item = await readAs('alice', `estates/portia/items/${id}`)
      expect(await nameOf('categories', item!.categoryId)).toBe('Cooking')
    }
  })

  it('refuses to remove an entry in use, saying how many Items use it', async () => {
    await createItem(store('admin'), draft({ photos: [] }))
    await createItem(store('admin'), draft({ title: 'Pan', photos: [] }))
    await expect(removeListEntry(store('admin'), 'categories', 'kitchen')).rejects.toThrow('Used by 2 Items')
    expect(await nameOf('categories', 'kitchen')).toBe('Kitchen')
  })

  it('removes an entry no Item uses', async () => {
    await createItem(store('admin'), draft({ locationId: null, photos: [] }))
    await removeListEntry(store('admin'), 'locations', 'attic')
    expect(await nameOf('locations', 'attic')).toBeUndefined()
  })
})

describe('a Member', () => {
  it("can't create Items, edit lists or upload photos", async () => {
    await expect(createItem(store('alice'), draft({ photos: [] }))).rejects.toThrow()
    await expect(createItem(store('alice'), draft())).rejects.toThrow()
    await expect(addListEntry(store('alice'), 'categories', 'Books')).rejects.toThrow()
    await expect(renameListEntry(store('alice'), 'locations', 'attic', 'Loft')).rejects.toThrow()
    expect((await readAs('alice', 'estates/portia'))?.itemCounter).toBe(4)
  })
})

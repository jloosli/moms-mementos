import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import { getBytes, ref, uploadString } from 'firebase/storage'

let env: RulesTestEnvironment

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-moms-mementos',
    storage: { rules: readFileSync('storage.rules', 'utf8') },
  })
})

afterAll(async () => {
  await env?.cleanup()
})

beforeEach(async () => {
  await env.clearStorage()
  await env.withSecurityRulesDisabled(async (ctx) => {
    await uploadString(ref(ctx.storage(), 'items/item1/photo.jpg'), 'photo')
  })
})

describe('item photos', () => {
  it('can be read by any signed-in user', async () => {
    const storage = env.authenticatedContext('alice').storage()
    await assertSucceeds(getBytes(ref(storage, 'items/item1/photo.jpg')))
  })

  it('cannot be read when signed out', async () => {
    const storage = env.unauthenticatedContext().storage()
    await assertFails(getBytes(ref(storage, 'items/item1/photo.jpg')))
  })

  it('cannot be written from the client', async () => {
    const storage = env.authenticatedContext('alice').storage()
    await assertFails(uploadString(ref(storage, 'items/item1/new.jpg'), 'x'))
  })
})

describe('other paths', () => {
  it('are closed to signed-in users', async () => {
    const storage = env.authenticatedContext('alice').storage()
    await assertFails(uploadString(ref(storage, 'other/file.txt'), 'x'))
  })
})

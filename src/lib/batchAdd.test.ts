import { describe, expect, it } from 'vitest'
import { batchDrafts, canSave, mergeRows, rowsFromPhotos, setRow, setShared, type BatchState } from './batchAdd'

let n = 0
const key = () => `k${++n}`
const start = (photos: string[]): BatchState<string> => ({ rows: rowsFromPhotos(photos, key), shared: {} })

describe('batch add', () => {
  it('picking 10 photos, merging two into one row and titling the rest gives 9 Items in row order', () => {
    const photos = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8', 'p9', 'p10']
    let state = start(photos)
    expect(state.rows).toHaveLength(10)

    // p5 is a second photo of the Item in row 2
    state = mergeRows(state, state.rows[4].key, state.rows[1].key)
    expect(state.rows).toHaveLength(9)
    state.rows.forEach((row, i) => (state = setRow(state, row.key, { title: `Item ${i + 1}` })))

    expect(canSave(state)).toBe(true)
    const drafts = batchDrafts(state)
    expect(drafts.map((d) => d.title)).toEqual(['Item 1', 'Item 2', 'Item 3', 'Item 4', 'Item 5', 'Item 6', 'Item 7', 'Item 8', 'Item 9'])
    expect(drafts.map((d) => d.photos)).toEqual([['p1'], ['p2', 'p5'], ['p3'], ['p4'], ['p6'], ['p7'], ['p8'], ['p9'], ['p10']])
  })

  it('cannot save while any row lacks a title (blank counts as missing)', () => {
    let state = start(['a', 'b', 'c'])
    expect(canSave(state)).toBe(false)
    state = setRow(state, state.rows[0].key, { title: 'Clock' })
    state = setRow(state, state.rows[2].key, { title: 'Lamp' })
    expect(canSave(state)).toBe(false)
    state = setRow(state, state.rows[1].key, { title: '   ' })
    expect(canSave(state)).toBe(false)
    state = setRow(state, state.rows[1].key, { title: 'Vase' })
    expect(canSave(state)).toBe(true)
  })

  it('a "same for all" Category applies to every row, whatever each row picked', () => {
    let state = start(['a', 'b', 'c'])
    state.rows.forEach((row, i) => (state = setRow(state, row.key, { title: `T${i}`, locationId: `loc${i}` })))
    state = setRow(state, state.rows[1].key, { categoryId: 'books' })
    state = setShared(state, 'categoryId', 'kitchen')
    expect(batchDrafts(state).map((d) => [d.categoryId, d.locationId])).toEqual([
      ['kitchen', 'loc0'],
      ['kitchen', 'loc1'],
      ['kitchen', 'loc2'],
    ])
  })

  it('"same for all" can be None, and turning it off goes back to each row\'s pick', () => {
    let state = start(['a', 'b'])
    state.rows.forEach((row) => (state = setRow(state, row.key, { title: 'T', locationId: 'attic' })))
    state = setShared(state, 'locationId', null)
    expect(batchDrafts(state).map((d) => d.locationId)).toEqual([null, null])
    state = setShared(state, 'locationId', undefined)
    expect(batchDrafts(state).map((d) => d.locationId)).toEqual(['attic', 'attic'])
  })
})

import { describe, expect, it } from 'vitest'
import {
  DEFAULT_DISTRIBUTION_FILTER,
  distributionCsv,
  distributionRows,
  familyGroupFilterOptions,
  filterDistributionRows,
  distributionChips,
  NO_INTEREST,
  NO_FAMILY_GROUP,
  chipRows,
  alsoWantedBy,
  distributionStatusText,
  interestedNames,
} from './distributionTable'

const groups = { smith: 'Smith', jones: 'Jones' }
const lists = { categories: { kitchen: 'Kitchen' }, locations: { attic: 'Attic' } }
const memberGroups = new Map<string, string | null>([
  ['ann', 'smith'],
  ['bo', 'smith'],
  ['cy', 'jones'],
  ['dee', null],
  ['eve', 'deleted-group'],
])
const item = (id: string, number: number, title: string, status: 'undecided' | 'given' | 'notGiven' = 'undecided', recipientFamilyGroupIds: string[] = []) => ({
  id, number, title, categoryId: id === 'a' ? 'kitchen' : null, locationId: id === 'a' ? 'attic' : null,
  distribution: { status, recipientFamilyGroupIds },
})
const items = [
  item('c', 3, 'Rug', 'given', ['jones']),
  item('a', 1, 'Teapot "big"'),
  item('d', 4, 'Lamp', 'notGiven'),
  item('b', 2, 'Clock', 'given', ['smith', 'jones']),
]
const interest = (uid: string, itemId: string) => ({ uid, itemId, email: `${uid}@example.com`, displayName: uid === 'bo' ? '' : uid.toUpperCase() })
const interests = [interest('ann', 'a'), interest('bo', 'a'), interest('dee', 'a'), interest('cy', 'b'), interest('eve', 'd')]
const rows = distributionRows(items, interests, memberGroups, groups)

describe('distributionRows', () => {
  it('sorts by Interest count, highest first (then Item number)', () => {
    expect(rows.map((r) => r.item.number)).toEqual([1, 2, 4, 3])
    expect(rows.map((r) => r.interestCount)).toEqual([3, 1, 1, 0])
  })
  it('puts each interested Member under their Family Group, or "No Family Group"', () => {
    const teapot = rows[0]
    expect(teapot.interestedByGroup.get('smith')?.map((i) => i.uid)).toEqual(['ann', 'bo'])
    expect(teapot.interestedByGroup.get('jones')).toBeUndefined()
    expect(teapot.interestedByGroup.get('')?.map((i) => i.uid)).toEqual(['dee'])
  })
  it('a Member whose group no longer exists counts as having no Family Group', () => {
    expect(rows[2].interestedByGroup.get('')?.map((i) => i.uid)).toEqual(['eve'])
  })
})

describe('filterDistributionRows', () => {
  const numbers = (f: Partial<typeof DEFAULT_DISTRIBUTION_FILTER>) =>
    filterDistributionRows(rows, { ...DEFAULT_DISTRIBUTION_FILTER, ...f }).map((r) => r.item.number)
  it('shows Undecided Items by default', () => {
    expect(numbers({})).toEqual([1])
  })
  it('filters by status, Category and Location', () => {
    expect(numbers({ status: '' })).toEqual([1, 2, 4, 3])
    expect(numbers({ status: 'given' })).toEqual([2, 3])
    expect(numbers({ status: 'notGiven' })).toEqual([4])
    expect(numbers({ status: '', categoryId: 'kitchen' })).toEqual([1])
    expect(numbers({ status: '', locationId: 'attic' })).toEqual([1])
  })
  it("a Family Group shows the Items its Members wanted plus what it has received", () => {
    expect(numbers({ status: '', familyGroupId: 'smith' })).toEqual([1, 2])
    expect(numbers({ status: '', familyGroupId: 'jones' })).toEqual([2, 3])
  })
  it('keeps just-edited (pinned) Items visible even when they no longer match', () => {
    // Clock (b) and Rug (c) are Given; the default filter shows only Undecided.
    const shown = filterDistributionRows(rows, DEFAULT_DISTRIBUTION_FILTER, new Set(['b']))
    expect(shown.map((r) => r.item.number)).toEqual([1, 2])
  })
})

describe('familyGroupFilterOptions', () => {
  it('counts Items each group wanted and received, by name', () => {
    expect(familyGroupFilterOptions(rows, groups)).toEqual([
      { id: 'jones', name: 'Jones', wanted: 1, received: 2 },
      { id: 'smith', name: 'Smith', wanted: 1, received: 1 },
    ])
  })
})

describe('distributionCsv', () => {
  it('one row per Item with the spec columns: a column per Family Group, No Family Group, Status, Recipients', () => {
    expect(distributionCsv(rows, lists, groups)).toBe(
      [
        '"Item number","Title","Category","Location","Interest count","Jones","Smith","No Family Group","Status","Recipients"',
        '"1","Teapot ""big""","Kitchen","Attic","3","","ANN (ann@example.com); bo@example.com","DEE (dee@example.com)","Undecided",""',
        '"2","Clock","","","1","CY (cy@example.com)","","","Given","Jones; Smith"',
        '"4","Lamp","","","1","","","EVE (eve@example.com)","Not given",""',
        '"3","Rug","","","0","","","","Given","Jones"',
      ].join('\n'),
    )
  })

  it('neutralises cells a spreadsheet would read as a formula', () => {
    const [row] = distributionRows(
      [{ ...rows[0].item, title: '=HYPERLINK("x")', categoryId: null, locationId: null }],
      [],
      memberGroups,
      {},
    )
    const titles = ['=1+1', '+SUM(A1)', '-2', '@cmd', '\tTab', '\rCR', 'Plain'].map((title) =>
      distributionCsv([{ ...row, item: { ...row.item, title } }], lists, {}).split('\n')[1].split(',')[1],
    )
    expect(titles).toEqual([`"'=1+1"`, `"'+SUM(A1)"`, `"'-2"`, `"'@cmd"`, `"'\tTab"`, `"'\rCR"`, '"Plain"'])
  })

  it('also neutralises a leading line feed and full-width formula markers', () => {
    const [row] = distributionRows([rows[0].item], [], memberGroups, {})
    for (const title of ['\n=1+1', '＝1+1', '＋1', '－1', '＠cmd']) {
      const csv = distributionCsv([{ ...row, item: { ...row.item, title } }], lists, {})
      expect(csv).toContain(`,"'${title}",`)
    }
  })
})

describe('distributionChips (phones)', () => {
  it('one chip per Family Group by name, then No Family Group and No Interest', () => {
    expect(distributionChips(groups)).toEqual([
      { kind: 'familyGroup', id: 'jones', name: 'Jones' },
      { kind: 'familyGroup', id: 'smith', name: 'Smith' },
      { kind: 'noFamilyGroup', id: NO_FAMILY_GROUP, name: 'No Family Group' },
      { kind: 'noInterest', id: NO_INTEREST, name: 'No Interest' },
    ])
  })
})

describe('chipRows (phones)', () => {
  const numbers = (chip: string, status: '' | 'undecided' | 'given' | 'notGiven' = '', pinned?: Set<string>) =>
    chipRows(rows, chip, status, pinned).map((r) => r.item.number)
  it("a Family Group's chip lists the Items its Members want (not what it only received)", () => {
    expect(numbers('smith')).toEqual([1])
    expect(numbers('jones')).toEqual([2])
  })
  it('No Family Group lists Items wanted by Members in no Family Group; No Interest lists Items nobody wants', () => {
    expect(numbers(NO_FAMILY_GROUP)).toEqual([1, 4])
    expect(numbers(NO_INTEREST)).toEqual([3])
  })
  it('applies the Status filter, keeping pinned (just-edited) Items visible', () => {
    expect(numbers(NO_FAMILY_GROUP, 'notGiven')).toEqual([4])
    expect(numbers(NO_FAMILY_GROUP, 'undecided')).toEqual([1])
    expect(numbers(NO_FAMILY_GROUP, 'undecided', new Set(['d']))).toEqual([1, 4])
    // Pinning never pulls in an Item from another chip.
    expect(numbers('smith', 'undecided', new Set(['b']))).toEqual([1])
  })
})

describe('interestedNames', () => {
  it("names a Family Group's interested Members, falling back to their email", () => {
    expect(interestedNames(rows[0], 'smith')).toEqual(['ANN', 'bo@example.com'])
    expect(interestedNames(rows[0], NO_FAMILY_GROUP)).toEqual(['DEE'])
    expect(interestedNames(rows[0], 'jones')).toEqual([])
  })
})

describe('alsoWantedBy (phones)', () => {
  it('names the other Family Groups that want the Item, by name', () => {
    const both = distributionRows([item('x', 9, 'Vase')], [interest('ann', 'x'), interest('cy', 'x'), interest('dee', 'x')], memberGroups, groups)[0]
    expect(alsoWantedBy(both, 'smith', groups)).toEqual(['Jones'])
    expect(alsoWantedBy(both, NO_FAMILY_GROUP, groups)).toEqual(['Jones', 'Smith'])
    expect(alsoWantedBy(rows[0], 'smith', groups)).toEqual([])
  })
})

describe('distributionStatusText', () => {
  it('Undecided, Not given, Given: <group>, or Shared: <groups>', () => {
    expect(distributionStatusText({ status: 'undecided', recipientFamilyGroupIds: [] }, groups)).toBe('Undecided')
    expect(distributionStatusText({ status: 'notGiven', recipientFamilyGroupIds: [] }, groups)).toBe('Not given')
    expect(distributionStatusText({ status: 'given', recipientFamilyGroupIds: ['jones'] }, groups)).toBe('Given: Jones')
    expect(distributionStatusText({ status: 'given', recipientFamilyGroupIds: ['smith', 'jones'] }, groups)).toBe('Shared: Jones, Smith')
  })
})

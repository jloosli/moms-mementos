import { describe, expect, it } from 'vitest'
import { distributionLabel, isRecipient, readDistribution, toggleRecipient } from './distribution'

const groups = { smith: 'Smith', jones: 'Jones' }

describe('distributionLabel (what a gallery card shows)', () => {
  it('names the single Recipient', () => {
    expect(distributionLabel({ status: 'given', recipientFamilyGroupIds: ['smith'] }, groups)).toBe('Given to the Smith Family Group')
  })
  it('says "Shared" for several Recipients', () => {
    expect(distributionLabel({ status: 'given', recipientFamilyGroupIds: ['smith', 'jones'] }, groups)).toBe('Shared')
  })
  it('says "Not given", and nothing while Undecided', () => {
    expect(distributionLabel({ status: 'notGiven', recipientFamilyGroupIds: [] }, groups)).toBe('Not given')
    expect(distributionLabel({ status: 'undecided', recipientFamilyGroupIds: [] }, groups)).toBeNull()
  })
})

describe('readDistribution', () => {
  it('treats a missing or unknown status as Undecided', () => {
    expect(readDistribution({})).toEqual({ status: 'undecided', recipientFamilyGroupIds: [] })
    expect(readDistribution({ distributionStatus: 'weird', recipientFamilyGroupIds: ['x'] })).toEqual({ status: 'undecided', recipientFamilyGroupIds: [] })
    expect(readDistribution({ distributionStatus: 'given', recipientFamilyGroupIds: ['smith'] })).toEqual({ status: 'given', recipientFamilyGroupIds: ['smith'] })
  })
})

describe('toggleRecipient (ticking Recipients inline)', () => {
  const undecided = { status: 'undecided' as const, recipientFamilyGroupIds: [] }
  it('ticking a group gives the Item to it; ticking a second makes it shared', () => {
    const one = toggleRecipient(undecided, 'smith', true)
    expect(one).toEqual({ status: 'given', recipientFamilyGroupIds: ['smith'] })
    expect(toggleRecipient(one, 'jones', true)).toEqual({ status: 'given', recipientFamilyGroupIds: ['smith', 'jones'] })
  })
  it('unticking the last Recipient goes back to Undecided', () => {
    expect(toggleRecipient({ status: 'given', recipientFamilyGroupIds: ['smith'] }, 'smith', false)).toEqual(undecided)
  })
  it('ticking a group on a Not given Item gives it to that group', () => {
    expect(toggleRecipient({ status: 'notGiven', recipientFamilyGroupIds: [] }, 'jones', true)).toEqual({ status: 'given', recipientFamilyGroupIds: ['jones'] })
  })
})

describe('isRecipient', () => {
  it('is true only for a Recipient of a Given Item', () => {
    expect(isRecipient({ status: 'given', recipientFamilyGroupIds: ['smith', 'jones'] }, 'jones')).toBe(true)
    expect(isRecipient({ status: 'given', recipientFamilyGroupIds: ['smith'] }, 'jones')).toBe(false)
    expect(isRecipient({ status: 'notGiven', recipientFamilyGroupIds: ['jones'] }, 'jones')).toBe(false)
  })
})

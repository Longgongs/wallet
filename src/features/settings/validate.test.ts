import { describe, expect, test } from 'vitest'
import { sampleBudget } from '../../sample/budget.ts'
import { isAccountNameTaken, isCardNameTaken } from './validate.ts'

describe('names', () => {
  const { accounts, cards } = sampleBudget()

  test('an account name is used once, whoever owns it', () => {
    expect(isAccountNameTaken(accounts, { ...accounts[0], id: 'new', ownerId: 'B' })).toBe(true)
    expect(isAccountNameTaken(accounts, { ...accounts[0], id: 'new', name: 'ใหม่' })).toBe(false)
  })

  test('two members may have cards of the same name, one member may not', () => {
    expect(isCardNameTaken(cards, { ...cards[0], id: 'new' })).toBe(true)
    expect(isCardNameTaken(cards, { ...cards[0], id: 'new', ownerId: 'B' })).toBe(false)
  })

  test('an item does not clash with itself', () => {
    expect(isAccountNameTaken(accounts, accounts[0])).toBe(false)
    expect(isCardNameTaken(cards, cards[0])).toBe(false)
  })
})

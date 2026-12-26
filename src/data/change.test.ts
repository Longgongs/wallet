import { describe, expect, test } from 'vitest'
import { FEBRUARY, JANUARY, demoBudget, sampleBudget } from '../sample/budget.ts'
import { applyChange, newId } from './change.ts'

const count = (items: unknown[]) => items.length

describe('applyChange', () => {
  test('saving an entry with a known id replaces it in place', () => {
    const budget = sampleBudget()
    const edited = { ...budget.entries[2], amount: 123 }
    const after = applyChange(budget, { type: 'saveEntry', entry: edited, scope: 'this' })

    expect(after.entries[2]).toEqual(edited)
    expect(count(after.entries)).toBe(count(budget.entries))
  })

  test('saving an entry with a new id appends it', () => {
    const budget = sampleBudget()
    const added = { ...budget.entries[1], id: 'new' }

    expect(applyChange(budget, { type: 'saveEntry', entry: added, scope: 'this' }).entries.at(-1)).toEqual(added)
  })

  test('deleting an entry removes only that entry', () => {
    const budget = sampleBudget()
    const after = applyChange(budget, { type: 'deleteEntry', id: 'a-food', scope: 'this' })

    expect(after.entries).toEqual(budget.entries.filter((e) => e.id !== 'a-food'))
  })

  test('toggling flips the settled status both ways', () => {
    const budget = sampleBudget()
    const settled = (b: typeof budget) => b.entries.find((e) => e.id === 'a-food')!.isSettled
    const on = applyChange(budget, { type: 'toggleSettled', id: 'a-food' })

    expect(settled(on)).toBe(true)
    expect(settled(applyChange(on, { type: 'toggleSettled', id: 'a-food' }))).toBe(false)
  })

  test('saves and deletes a card transaction', () => {
    const budget = sampleBudget()
    const added = { ...budget.cardTransactions[2], id: 'new' }
    const saved = applyChange(budget, { type: 'saveCardTransaction', transaction: added, scope: 'this' })

    expect(saved.cardTransactions.at(-1)).toEqual(added)
    expect(applyChange(saved, { type: 'deleteCardTransaction', id: 'new', scope: 'this' })).toEqual(budget)
  })

  test('a card item made monthly also appears in the months that already exist', () => {
    const budget = demoBudget()
    const insurance = budget.cardTransactions.find((t) => t.id === 'a-insurance')!
    const after = applyChange(budget, {
      type: 'saveCardTransaction', transaction: { ...insurance, repeat: { kind: 'monthly' } }, scope: 'this',
    })

    expect(after.cardTransactions.at(-1)).toMatchObject({
      month: FEBRUARY, cardId: 'card-a', description: insurance.description, amount: insurance.amount,
    })
  })

  test('an entry copied to a later month starts unsettled', () => {
    const budget = demoBudget()
    const withdrawal = budget.entries.find((e) => e.id === 'a-withdraw')!
    const after = applyChange(budget, {
      type: 'saveEntry', entry: { ...withdrawal, repeat: { kind: 'monthly' } }, scope: 'this',
    })

    expect(after.entries.at(-1)).toMatchObject({
      month: FEBRUARY, memberId: 'A', fromAccountId: 'savings-a', isSettled: false,
    })
  })

  test('a card has one payment per month: setting it again replaces it', () => {
    const budget = sampleBudget()
    const january = { month: JANUARY, cardId: 'card-a', amount: 5, cashback: 1 }
    const february = { month: FEBRUARY, cardId: 'card-a', amount: 7, cashback: 0 }
    const after = applyChange(
      applyChange(budget, { type: 'setCardPayment', payment: january }),
      { type: 'setCardPayment', payment: february },
    )

    expect(after.cardPayments).toEqual([january, february])
  })

  test('never modifies the budget it was given', () => {
    const budget = sampleBudget()
    applyChange(budget, { type: 'toggleSettled', id: 'a-food' })
    applyChange(budget, { type: 'setCardPayment', payment: { month: JANUARY, cardId: 'card-a', amount: 5, cashback: 0 } })

    expect(budget).toEqual(sampleBudget())
  })

  test('saves a card or an account in place, or appends a new one', () => {
    const budget = sampleBudget()
    const card = { ...budget.cards[0], isActive: false }
    const account = { ...budget.accounts[0], id: 'new', name: 'ใหม่' }

    expect(applyChange(budget, { type: 'saveCard', card }).cards).toEqual([card, budget.cards[1]])
    expect(applyChange(budget, { type: 'saveAccount', account }).accounts).toEqual([...budget.accounts, account])
  })
})

test('newId makes a different version 4 UUID every time', () => {
  const ids = Array.from({ length: 100 }, newId)
  expect(new Set(ids).size).toBe(100)
  for (const id of ids) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
})

import { describe, expect, test } from 'vitest'
import { FEBRUARY, JANUARY, demoBudget, sampleBudget } from '../sample/budget.ts'
import { applyChange } from './change.ts'
import { changesBetween, fromSatang, toBudget } from './rows.ts'
import type { Tables } from './rows.ts'

const monthIds = new Map([[JANUARY, 'jan'], [FEBRUARY, 'feb']])

test('fromSatang writes exact decimals', () => {
  expect(fromSatang(1_500_025)).toBe('15000.25')
  expect(fromSatang(5)).toBe('0.05')
  expect(fromSatang(0)).toBe('0.00')
  expect(fromSatang(-150)).toBe('-1.50')
})

describe('toBudget', () => {
  const repeat = { repeat: 'installment' as const, installment_no: 2, installment_total: 10 }
  const tables: Tables = {
    months: [{ id: 'jan', month: JANUARY }],
    members: [{ id: 'A', user_id: 'user-a', display_name: 'A' }],
    savings_accounts: [{ id: 's', name: 'สะสม A', owner_id: 'A', initial_balance: '100000.10', is_active: true }],
    cards: [{ id: 'c', name: 'บัตร A', owner_id: 'A', due_day: null, initial_balance: 0.29, is_active: false }],
    entries: [{
      id: 'e', month_id: 'jan', series_id: 'es', member_id: 'A', type: 'expense', description: 'x', target: null,
      amount: 0.29, is_settled: true, from_account_id: 's', to_account_id: null, ...repeat,
    }],
    card_transactions: [{ id: 't', month_id: 'jan', series_id: 'cs', card_id: 'c', description: 'y', amount: 3000, ...repeat }],
    card_payments: [{ month_id: 'jan', card_id: 'c', amount: '1000.00', cashback: 400 }],
    entry_series: [{
      id: 'es', start_month: JANUARY, end_month: null, member_id: 'A', type: 'expense', description: 'x', target: 5,
      amount: 1.1, from_account_id: null, to_account_id: null, ...repeat,
    }],
    card_series: [{ id: 'cs', start_month: JANUARY, end_month: FEBRUARY, card_id: 'c', description: 'y', amount: 3000, ...repeat }],
  }

  test('reads amounts sent as numbers or text, without rounding errors', () => {
    const budget = toBudget(tables)
    const installment = { kind: 'installment', no: 2, total: 10 }

    expect(budget).toEqual({
      months: [JANUARY],
      members: [{ id: 'A', name: 'A' }],
      accounts: [{ id: 's', name: 'สะสม A', ownerId: 'A', initialBalance: 10_000_010, isActive: true }],
      cards: [{ id: 'c', name: 'บัตร A', ownerId: 'A', dueDay: null, initialBalance: 29, isActive: false }],
      entries: [{
        id: 'e', month: JANUARY, seriesId: 'es', memberId: 'A', type: 'expense', description: 'x', target: null, amount: 29,
        isSettled: true, fromAccountId: 's', toAccountId: null, repeat: installment,
      }],
      cardTransactions: [{ id: 't', month: JANUARY, seriesId: 'cs', cardId: 'c', description: 'y', amount: 300_000, repeat: installment }],
      cardPayments: [{ month: JANUARY, cardId: 'c', amount: 100_000, cashback: 40_000 }],
      entrySeries: [{
        id: 'es', startMonth: JANUARY, endMonth: null,
        template: { memberId: 'A', type: 'expense', description: 'x', target: 500, amount: 110, fromAccountId: null, toAccountId: null, repeat: installment },
      }],
      cardSeries: [{ id: 'cs', startMonth: JANUARY, endMonth: FEBRUARY, template: { cardId: 'c', description: 'y', amount: 300_000, repeat: installment } }],
    })
  })
})

describe('changesBetween', () => {
  const changesOf = (change: Parameters<typeof applyChange>[1], budget = demoBudget()) =>
    changesBetween(budget, applyChange(budget, change), monthIds)

  test('is empty when nothing changed', () => {
    expect(changesBetween(sampleBudget(), sampleBudget(), monthIds)).toEqual({})
  })

  test('sends only the changed columns, so it cannot undo what the other person changed', () => {
    expect(changesOf({ type: 'toggleSettled', id: 'a-food' })).toEqual({
      entries: { update: [{ id: 'a-food', is_settled: true }] },
    })
  })

  test('sends a payment without the unchanged cash back', () => {
    const payment = { month: JANUARY, cardId: 'card-a', amount: 1_540_000, cashback: 0 }
    expect(changesOf({ type: 'setCardPayment', payment })).toEqual({
      card_payments: [{ month_id: 'jan', card_id: 'card-a', amount: '15400.00' }],
    })
  })

  test('a new repeating item: its series and a copy for each month', () => {
    const budget = demoBudget()
    const entry = { ...budget.entries[2], id: 'new', seriesId: null, amount: 12_345, target: null }
    const changes = changesOf({ type: 'saveEntry', entry, scope: 'this' }, budget)

    expect(changes.entry_series?.insert).toMatchObject([{ start_month: JANUARY, end_month: null, amount: '123.45', repeat: 'monthly' }])
    expect(changes.entries?.insert).toMatchObject([
      { id: 'new', month_id: 'jan', amount: '123.45', target: null, is_settled: false, installment_no: null },
      { month_id: 'feb', amount: '123.45' },
    ])
    expect(changes.entries?.insert?.map((row) => row.series_id)).toEqual(Array(2).fill(changes.entry_series?.insert?.[0].id))
  })

  test('cancelling a repeating item: deletes the copies and ends the series', () => {
    expect(changesOf({ type: 'deleteCardTransaction', id: 'a-streaming-2', scope: 'future' })).toEqual({
      card_series: { update: [{ id: 'a-streaming', end_month: JANUARY }] },
      card_transactions: { delete: ['a-streaming-2'] },
    })
  })
})

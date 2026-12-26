import { describe, expect, test } from 'vitest'
import { memberCardBills } from '../../domain/budget.ts'
import type { Budget } from '../../domain/types.ts'
import { FEBRUARY, JANUARY, demoBudget, sampleBudget } from '../../sample/budget.ts'
import { checklist } from './checklist.ts'
import type { ChecklistRow } from './checklist.ts'

const groupsOf = (budget: Budget, memberId: string, month = JANUARY) =>
  checklist(
    budget.entries.filter((e) => e.memberId === memberId && e.month === month),
    memberCardBills(budget, memberId, month),
  )
const ids = (rows: ChecklistRow[]) => rows.map((row) => (row.kind === 'entry' ? row.entry.id : row.bill.card.id))

describe('checklist', () => {
  test('puts unpaid expenses and cards apart from what is done', () => {
    const { toReceive, toPay, done } = groupsOf(sampleBudget(), 'A')

    expect(ids(toReceive)).toEqual([])
    expect(ids(toPay)).toEqual(['a-house', 'a-food', 'a-save', 'a-repair', 'card-a'])
    expect(ids(done)).toEqual(['a-salary', 'a-withdraw'])
  })

  test('income not received yet has a group of its own', () => {
    expect(ids(groupsOf(demoBudget(), 'B', FEBRUARY).toReceive)).toEqual(['b-salary-2'])
  })

  test('a fully paid card is done, after the entries', () => {
    const budget = sampleBudget()
    budget.cardPayments = [{ month: JANUARY, cardId: 'card-a', amount: 1_540_000, cashback: 0 }]
    const { toPay, done } = groupsOf(budget, 'A')

    expect(ids(toPay)).not.toContain('card-a')
    expect(ids(done)).toEqual(['a-salary', 'a-withdraw', 'card-a'])
  })
})

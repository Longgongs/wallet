import { expect, test } from 'vitest'
import { sampleBudget } from '../sample/budget.ts'
import { incomeBreakdown } from './breakdown.ts'
import { summarizeMonth } from './budget.ts'

const baht = (amount: number) => amount * 100
const total = summarizeMonth(sampleBudget(), '2027-01-01').total
const shares = (summary: Parameters<typeof incomeBreakdown>[0]) =>
  Object.fromEntries(incomeBreakdown(summary).map((p) => [p.line, p.share]))

test('the parts of the example add up to the income', () => {
  const parts = incomeBreakdown(total)
  expect(parts.map((p) => [p.line, p.amount])).toEqual([
    ['generalExpense', baht(26_000)],
    ['cardSpending', baht(16_800)],
    ['toSavings', baht(15_000)],
    ['remaining', baht(44_200)],
  ])
  expect(parts.reduce((sum, p) => sum + p.amount, 0)).toBe(total.income)
  expect(shares(total).generalExpense).toBeCloseTo(26_000 / 102_000)
  expect(parts.reduce((sum, p) => sum + p.share, 0)).toBeCloseTo(1)
})

test('when more is spent than earned, the spending fills the whole bar', () => {
  const overspent = { ...total, income: baht(100), generalExpense: baht(150), cardSpending: baht(50), toSavings: 0, remaining: baht(-100) }
  expect(shares(overspent)).toEqual({ generalExpense: 0.75, cardSpending: 0.25, toSavings: 0, remaining: 0 })
})

test('cash back above the card spending takes no space', () => {
  const refunded = { ...total, income: baht(100), generalExpense: baht(50), cardSpending: baht(-10), toSavings: 0, remaining: baht(60) }
  expect(shares(refunded).cardSpending).toBe(0)
  expect(shares(refunded).generalExpense).toBeCloseTo(50 / 110)
})

test('an empty month has no shares', () => {
  const empty = { ...total, income: 0, generalExpense: 0, cardSpending: 0, toSavings: 0, remaining: 0 }
  expect(Object.values(shares(empty))).toEqual([0, 0, 0, 0])
})

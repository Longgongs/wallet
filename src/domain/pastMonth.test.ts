import { describe, expect, test } from 'vitest'
import { JANUARY, FEBRUARY, sampleBudget } from '../sample/budget.ts'
import { summarizeMonth } from './budget.ts'
import { planNextMonth } from './nextMonth.ts'
import { pastMonthProblem } from './pastMonth.ts'

const DECEMBER = '2026-12-01'
const withDecember = () => {
  const budget = sampleBudget()
  return { ...budget, months: [DECEMBER, ...budget.months] }
}

describe('pastMonthProblem', () => {
  test('allows any missing month before the latest one, also in a gap', () => {
    expect(pastMonthProblem([JANUARY], DECEMBER)).toBeNull()
    expect(pastMonthProblem([JANUARY], '2025-06-01')).toBeNull()
    expect(pastMonthProblem(['2026-10-01', JANUARY], DECEMBER)).toBeNull()
  })

  test('refuses a month that exists, and one after the latest', () => {
    expect(pastMonthProblem([JANUARY], JANUARY)).toBe('exists')
    expect(pastMonthProblem([JANUARY], FEBRUARY)).toBe('notPast')
  })
})

describe('an added past month', () => {
  test('is empty, and changes neither the later months nor the next one', () => {
    const before = sampleBudget()
    const after = withDecember()

    expect(summarizeMonth(after, DECEMBER).total).toMatchObject({ income: 0, generalExpense: 0, remaining: 0 })
    expect(summarizeMonth(after, JANUARY)).toEqual(summarizeMonth(before, JANUARY))
    expect(planNextMonth(after)).toEqual(planNextMonth(before))
  })

  test('its savings count in the balances of later months', () => {
    const budget = withDecember()
    const saving = budget.entries.find((e) => e.id === 'a-save')!
    budget.entries = [...budget.entries, { ...saving, id: 'past', month: DECEMBER, seriesId: null, repeat: { kind: 'once' } }]

    const { byMember } = summarizeMonth(budget, JANUARY)
    expect(byMember.B.savingsBalance).toBe(5_000_000)
    expect(byMember.A.remaining).toBe(1_860_000)
  })
})

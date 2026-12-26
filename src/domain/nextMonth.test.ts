import { describe, expect, test } from 'vitest'
import { FEBRUARY, JANUARY, sampleBudget, sampleBudgetWithFebruary } from '../sample/budget.ts'
import { planNextMonth } from './nextMonth.ts'
import type { Budget } from './types.ts'

const names = (items: { description: string }[]) => items.map((i) => i.description)
const ending = (budget: Budget) =>
  Object.fromEntries([...planNextMonth(budget).endingEntries, ...planNextMonth(budget).endingCardItems].map((e) => [e.item.description, e.reason]))

describe('planNextMonth', () => {
  test('is for the month after the latest one, also across a year', () => {
    expect(planNextMonth(sampleBudget()).month).toBe(FEBRUARY)
    expect(planNextMonth({ ...sampleBudget(), months: ['2027-11-01', '2027-12-01'] }).month).toBe('2028-01-01')
  })

  test('the worked example: three card items come along', () => {
    const { cardItems } = planNextMonth(sampleBudget())
    expect(cardItems.map((i) => [i.description, i.repeat])).toEqual([
      ['สตรีมมิง', { kind: 'monthly' }],
      ['โทรศัพท์', { kind: 'installment', no: 3, total: 10 }],
      ['ประกันอุบัติเหตุ', { kind: 'monthly' }],
    ])
  })

  test('says why the other items end', () => {
    expect(ending(sampleBudget())).toEqual({
      'ดึงเงินเก็บมาจ่ายเบี้ยประกัน': 'once',
      'ซ่อมบ้าน จ่ายตรงจากเงินเก็บ': 'once',
      'เบี้ยประกัน': 'once',
      'เสื้อผ้า': 'paidOff',
    })
  })

  test('a retired card keeps only its unfinished installments', () => {
    const budget = sampleBudget()
    budget.cards[0].isActive = false
    expect(names(planNextMonth(budget).cardItems)).toEqual(['โทรศัพท์', 'ประกันอุบัติเหตุ'])
    expect(ending(budget)['สตรีมมิง']).toBe('retiredCard')
  })

  test('amounts come from the series, not from a change to one month', () => {
    const budget = sampleBudget()
    budget.entries.find((e) => e.id === 'a-house')!.amount = 1
    expect(planNextMonth(budget).entries.find((e) => e.description === 'ค่าบ้าน')!.amount).toBe(1_500_000)
  })

  test('an item deleted from the latest month only comes back', () => {
    const budget = sampleBudget()
    budget.entries = budget.entries.filter((e) => e.id !== 'a-house')
    expect(names(planNextMonth(budget).entries)).toContain('ค่าบ้าน')
  })

  test('a cancelled series does not come along', () => {
    const budget = sampleBudget()
    budget.entrySeries.find((s) => s.id === 'a-house')!.endMonth = JANUARY
    expect(names(planNextMonth(budget).entries)).not.toContain('ค่าบ้าน')
    expect(ending(budget)['ค่าบ้าน']).toBe('cancelled')
  })

  test('copies an entry with a retired savings account, and points it out', () => {
    const budget = sampleBudget()
    budget.accounts.find((a) => a.id === 'savings-b')!.isActive = false
    const plan = planNextMonth(budget)
    expect(plan.entries.filter((e) => e.retiredAccount).map((e) => [e.memberId, e.description, e.retiredAccount])).toEqual([
      ['A', 'เงินเก็บ', 'สะสม B'],
      ['B', 'เงินเก็บ', 'สะสม B'],
    ])
    expect(plan.entries).toHaveLength(8)
  })

  test('only the latest month counts as ending', () => {
    expect(ending(sampleBudgetWithFebruary())).toEqual({})
  })
})

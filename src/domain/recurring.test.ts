import { describe, expect, test } from 'vitest'
import { deleteItem, repeatAt, saveItem } from './recurring.ts'
import type { Ledger, Scope } from './recurring.ts'
import type { MonthKey, Repeat } from './types.ts'

const JAN = '2027-01-01'
const FEB = '2027-02-01'
const MAR = '2027-03-01'
const APR = '2027-04-01'
const MONTHS = [JAN, FEB, MAR]

interface Item {
  id: string
  month: MonthKey
  seriesId: string | null
  repeat: Repeat
  amount: number
  isSettled: boolean
}
type Template = Pick<Item, 'repeat' | 'amount'>
type Book = Ledger<Item, Template>

const kind = {
  toTemplate: ({ repeat, amount }: Item): Template => ({ repeat, amount }),
  newItem: (template: Template) => ({ ...template, isSettled: false }),
}

const empty: Book = { items: [], series: [] }
const monthly: Repeat = { kind: 'monthly' }
const once: Repeat = { kind: 'once' }
const installment = (no: number, total: number): Repeat => ({ kind: 'installment', no, total })

const item = (month: MonthKey, repeat: Repeat, amount = 100): Item => ({
  id: 'first', month, seriesId: null, repeat, amount, isSettled: true,
})

let ids = 0
const save = (book: Book, value: Item, scope: Scope = 'future') =>
  saveItem(book, value, { scope, months: MONTHS, newId: () => `id-${++ids}`, kind })

const inMonth = (book: Book, month: MonthKey) => book.items.find((i) => i.month === month)
const amounts = (book: Book) => MONTHS.map((m) => inMonth(book, m)?.amount ?? null)
/** What the next new month would receive. */
const nextMonth = (book: Book) =>
  book.series.filter((s) => repeatAt(s, APR)).map((s) => s.template.amount)

describe('adding', () => {
  test('a one-time item stays in its month', () => {
    const book = save(empty, item(JAN, once))
    expect(amounts(book)).toEqual([100, null, null])
    expect(nextMonth(book)).toEqual([])
  })

  test('a monthly item appears in every later month, existing and new, but not earlier', () => {
    const book = save(empty, item(FEB, monthly))
    expect(amounts(book)).toEqual([null, 100, 100])
    expect(nextMonth(book)).toEqual([100])
  })

  test('copies start unsettled and have their own id', () => {
    const book = save(empty, item(JAN, monthly))
    expect(book.items.map((i) => i.isSettled)).toEqual([true, false, false])
    expect(new Set(book.items.map((i) => i.id)).size).toBe(3)
  })

  test('installments count up and stop after the last one', () => {
    const book = save(empty, item(JAN, installment(9, 10)))
    expect(book.items.map((i) => i.repeat)).toEqual([installment(9, 10), installment(10, 10)])
    expect(nextMonth(book)).toEqual([])
  })
})

describe('editing', () => {
  const book = save(empty, item(JAN, monthly))
  const february = inMonth(book, FEB)!

  test('this month only: other months and new months keep the old amount', () => {
    const after = save(book, { ...february, amount: 150 }, 'this')
    expect(amounts(after)).toEqual([100, 150, 100])
    expect(nextMonth(after)).toEqual([100])
  })

  test('this month only, in the latest month: a new month still gets the old amount', () => {
    const after = save(book, { ...inMonth(book, MAR)!, amount: 150 }, 'this')
    expect(nextMonth(after)).toEqual([100])
  })

  test('from this month on: earlier months keep the old amount', () => {
    const after = save(book, { ...february, amount: 150 }, 'future')
    expect(amounts(after)).toEqual([100, 150, 150])
    expect(nextMonth(after)).toEqual([150])
  })

  test('from this month on keeps the settled status of later months', () => {
    const settled = save(book, { ...inMonth(book, MAR)!, isSettled: true }, 'this')
    const after = save(settled, { ...february, amount: 150 }, 'future')
    expect(inMonth(after, MAR)).toMatchObject({ amount: 150, isSettled: true })
  })

  test('a one-time item turned monthly spreads to later months', () => {
    const single = save(empty, item(JAN, once))
    const after = save(single, { ...inMonth(single, JAN)!, repeat: monthly })
    expect(amounts(after)).toEqual([100, 100, 100])
    expect(nextMonth(after)).toEqual([100])
  })

  test('a monthly item turned one-time leaves later months, not earlier ones', () => {
    const after = save(book, { ...february, repeat: once })
    expect(amounts(after)).toEqual([100, 100, null])
    expect(nextMonth(after)).toEqual([])
  })

  test('more installments fill the later months, fewer remove them', () => {
    const plan = save(empty, item(JAN, installment(1, 2)))
    const longer = save(plan, { ...inMonth(plan, JAN)!, repeat: installment(1, 4) })
    expect(longer.items.map((i) => i.repeat)).toEqual([installment(1, 4), installment(2, 4), installment(3, 4)])
    expect(repeatAt(longer.series[0], APR)).toEqual(installment(4, 4))

    const shorter = save(longer, { ...inMonth(longer, JAN)!, repeat: installment(1, 1) })
    expect(amounts(shorter)).toEqual([100, null, null])
  })
})

describe('deleting', () => {
  const book = save(empty, item(JAN, monthly))
  const february = inMonth(book, FEB)!

  test('this month only: it comes back in the next months', () => {
    const after = deleteItem(book, february.id, 'this')
    expect(amounts(after)).toEqual([100, null, 100])
    expect(nextMonth(after)).toEqual([100])
  })

  test('from this month on: earlier months stay', () => {
    const after = deleteItem(book, february.id, 'future')
    expect(amounts(after)).toEqual([100, null, null])
    expect(nextMonth(after)).toEqual([])
  })

  test('a later edit does not bring back a month that was deleted on purpose', () => {
    const gap = deleteItem(book, february.id, 'this')
    const after = save(gap, { ...inMonth(gap, JAN)!, amount: 150 }, 'future')
    expect(amounts(after)).toEqual([150, null, 150])
  })

  test('editing an old month does not restart a cancelled item', () => {
    const cancelled = deleteItem(book, february.id, 'future')
    const after = save(cancelled, { ...inMonth(cancelled, JAN)!, amount: 150 }, 'future')
    expect(amounts(after)).toEqual([150, null, null])
    expect(nextMonth(after)).toEqual([])
  })

  test('a one-time item is simply removed', () => {
    expect(deleteItem(save(empty, item(JAN, once)), 'first', 'this').items).toEqual([])
  })

  test('other items are left alone', () => {
    const other = { ...item(FEB, once, 7), id: 'other' }
    const after = deleteItem(save(book, other), february.id, 'future')
    expect(after.items).toContainEqual(other)
  })
})

test('installments keep counting across a year end', () => {
  const series = { id: 's', startMonth: '2027-11-01', endMonth: null, template: { repeat: installment(2, 10) } }
  expect(repeatAt(series, '2028-02-01')).toEqual(installment(5, 10))
  expect(repeatAt(series, '2027-10-01')).toBeNull()
})

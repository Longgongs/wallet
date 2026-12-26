import { describe, expect, test } from 'vitest'
import { FEBRUARY, JANUARY, sampleBudget, sampleBudgetWithFebruary } from '../sample/budget.ts'
import { accountStatement, allCardsStatement, cardStatement, memberCardBills, summarizeMonth, toggledPayment } from './budget.ts'
import type { Summary } from './budget.ts'
import type { Budget, Entry } from './types.ts'

const baht = (amount: number) => amount * 100

const newEntry = (fields: Partial<Entry>): Entry => ({
  id: 'new',
  month: JANUARY,
  seriesId: null,
  memberId: 'A',
  type: 'expense',
  description: 'test',
  target: null,
  amount: 0,
  isSettled: false,
  fromAccountId: null,
  toAccountId: null,
  repeat: { kind: 'once' },
  ...fields,
})

describe('worked example from CLAUDE.md', () => {
  test.each<[keyof Summary, number, number, number]>([
    ['income', 62_000, 40_000, 102_000],
    ['generalExpense', 23_000, 3_000, 26_000],
    ['fromSavings', 14_000, 0, 14_000],
    ['cardSpending', 15_400, 1_400, 16_800],
    ['toSavings', 5_000, 10_000, 15_000],
    ['remaining', 18_600, 25_600, 44_200],
    ['unpaidExpense', 30_000, 10_000, 40_000],
    ['cardOutstanding', 14_400, 1_400, 15_800],
    ['savingsBalance', 86_000, 45_000, 131_000],
  ])('%s is A %i / B %i / total %i', (line, a, b, total) => {
    const { byMember, total: sum } = summarizeMonth(sampleBudget(), JANUARY)
    expect(byMember.A[line]).toBe(baht(a))
    expect(byMember.B[line]).toBe(baht(b))
    expect(sum[line]).toBe(baht(total))
  })
})

describe('mistakes made in the Sheet version', () => {
  test("1. saving into the other member's account reduces the payer and grows the owner's account", () => {
    const budget = sampleBudget()
    const before = summarizeMonth(budget, JANUARY).byMember
    budget.entries.push(newEntry({ memberId: 'A', amount: baht(100), toAccountId: 'savings-b' }))
    const after = summarizeMonth(budget, JANUARY).byMember

    expect(after.A.remaining - before.A.remaining).toBe(baht(-100))
    expect(after.B.remaining).toBe(before.B.remaining)
    expect(after.A.savingsBalance).toBe(before.A.savingsBalance)
    expect(after.B.savingsBalance - before.B.savingsBalance).toBe(baht(100))
  })

  test('2. savings withdrawn as income count once in remaining', () => {
    const budget = sampleBudget()
    const before = summarizeMonth(budget, JANUARY).byMember.A
    budget.entries.push(newEntry({ type: 'income', amount: baht(100), fromAccountId: 'savings-a' }))
    const after = summarizeMonth(budget, JANUARY).byMember.A

    expect(after.income - before.income).toBe(baht(100))
    expect(after.fromSavings - before.fromSavings).toBe(baht(100))
    expect(after.remaining - before.remaining).toBe(baht(100))
    expect(after.savingsBalance - before.savingsBalance).toBe(baht(-100))
  })

  test('3. an expense paid straight from savings does not reduce remaining', () => {
    const budget = sampleBudget()
    const before = summarizeMonth(budget, JANUARY).byMember.A
    budget.entries.push(newEntry({ amount: baht(100), fromAccountId: 'savings-a' }))
    const after = summarizeMonth(budget, JANUARY).byMember.A

    expect(after.remaining).toBe(before.remaining)
    expect(after.generalExpense).toBe(before.generalExpense)
    expect(after.savingsBalance - before.savingsBalance).toBe(baht(-100))
  })

  test('4. paying a card bill only reduces the outstanding balance', () => {
    const budget = sampleBudget()
    const before = summarizeMonth(budget, JANUARY).byMember.A
    budget.cardPayments[0].amount += baht(100)
    const after = summarizeMonth(budget, JANUARY).byMember.A

    expect(after).toEqual({ ...before, cardOutstanding: before.cardOutstanding - baht(100) })
  })

  test('5. every card is counted, however many there are', () => {
    const budget = sampleBudget()
    for (let n = 1; n <= 20; n++) {
      budget.cards.push({ id: `extra-${n}`, name: `extra ${n}`, ownerId: 'A', dueDay: null, initialBalance: 0, isActive: true })
      budget.cardTransactions.push({
        id: `extra-${n}`, month: JANUARY, seriesId: null, cardId: `extra-${n}`, description: 'test', amount: baht(10), repeat: { kind: 'once' },
      })
    }
    const { A } = summarizeMonth(budget, JANUARY).byMember

    expect(A.cardSpending).toBe(baht(15_400 + 200))
    expect(A.cardOutstanding).toBe(baht(14_400 + 200))
  })

  test('6. a month that nets to nothing is plain zero, not negative zero', () => {
    const budget = { ...sampleBudget(), entries: [], cardTransactions: [], cardPayments: [] }

    expect(summarizeMonth(budget, JANUARY).byMember.A.remaining).toBe(0)
  })
})

describe('what must not affect the summary', () => {
  test('target is never used', () => {
    const budget = sampleBudget()
    const before = summarizeMonth(budget, JANUARY)
    for (const e of budget.entries) e.target = baht(999_999)

    expect(summarizeMonth(budget, JANUARY)).toEqual(before)
  })

  test('settled status only changes the unpaid expense line', () => {
    const budget = sampleBudget()
    const before = summarizeMonth(budget, JANUARY).byMember.A
    for (const e of budget.entries) e.isSettled = true

    expect(summarizeMonth(budget, JANUARY).byMember.A).toEqual({ ...before, unpaidExpense: 0 })
  })

  test('income not yet received is not an unpaid expense', () => {
    const budget = sampleBudget()
    for (const e of budget.entries) e.isSettled = e.type === 'expense'

    expect(summarizeMonth(budget, JANUARY).total.unpaidExpense).toBe(0)
  })

  test('retired cards and accounts still count', () => {
    const budget = sampleBudget()
    const before = summarizeMonth(budget, JANUARY)
    for (const item of [...budget.cards, ...budget.accounts]) item.isActive = false

    expect(summarizeMonth(budget, JANUARY)).toEqual(before)
  })
})

describe('savings account statement', () => {
  test('shows opening, deposits, withdrawals and closing', () => {
    expect(accountStatement(sampleBudget(), 'savings-a', JANUARY)).toEqual({
      opening: baht(100_000), deposits: 0, withdrawals: baht(14_000), closing: baht(86_000),
    })
    expect(accountStatement(sampleBudget(), 'savings-b', JANUARY)).toEqual({
      opening: baht(20_000), deposits: baht(9_000), withdrawals: 0, closing: baht(29_000),
    })
  })

  test('editing an old month moves the next opening balance', () => {
    const budget = sampleBudget()
    expect(accountStatement(budget, 'savings-b', FEBRUARY).opening).toBe(baht(29_000))

    budget.entries.find((e) => e.id === 'b-save')!.amount = baht(4_500)
    expect(accountStatement(budget, 'savings-b', FEBRUARY).opening).toBe(baht(29_500))
  })

  test('later months do not leak into earlier ones', () => {
    const budget = sampleBudget()
    budget.entries.push(newEntry({ month: FEBRUARY, amount: baht(100), toAccountId: 'savings-a' }))

    expect(accountStatement(budget, 'savings-a', JANUARY).closing).toBe(baht(86_000))
  })

  test('an unknown account is an error', () => {
    expect(() => accountStatement(sampleBudget(), 'nope', JANUARY)).toThrow(/unknown savings account/i)
  })
})

describe('card statement', () => {
  test('starts from the balance owed before the first month', () => {
    const budget = sampleBudget()
    budget.cards[0].initialBalance = baht(700)

    expect(cardStatement(budget, 'card-a', JANUARY)).toMatchObject({
      opening: baht(700), spent: baht(15_400), paid: baht(1_000), outstanding: baht(15_100),
    })
  })

  test('carries the unpaid balance into the next month', () => {
    const { byMember, total } = summarizeMonth(sampleBudgetWithFebruary(), FEBRUARY)

    expect(byMember.A.cardOutstanding).toBe(baht(17_800))
    expect(byMember.B.cardOutstanding).toBe(baht(1_900))
    expect(total.cardOutstanding).toBe(baht(19_700))
  })

  test('the carried balance is not spent again', () => {
    const { A } = summarizeMonth(sampleBudgetWithFebruary(), FEBRUARY).byMember

    expect(A.cardSpending).toBe(baht(3_400))
    expect(A.remaining).toBe(baht(-3_400))
  })

  test('editing an old payment moves the next opening balance', () => {
    const budget = sampleBudgetWithFebruary()
    budget.cardPayments[0].amount = baht(15_400)

    expect(cardStatement(budget, 'card-a', FEBRUARY).opening).toBe(0)
  })

  test('an overpayment carries over as credit', () => {
    const budget = sampleBudgetWithFebruary()
    budget.cardPayments[0].amount = baht(15_500)

    expect(cardStatement(budget, 'card-a', FEBRUARY)).toMatchObject({
      opening: baht(-100), spent: baht(3_400), paid: 0, outstanding: baht(3_300),
    })
  })

  test('the total row adds up every card', () => {
    expect(allCardsStatement(sampleBudgetWithFebruary(), FEBRUARY)).toMatchObject({
      opening: baht(15_800), spent: baht(3_900), paid: 0, outstanding: baht(19_700),
    })
  })

  test('an unknown card is an error', () => {
    expect(() => cardStatement(sampleBudget(), 'nope', JANUARY)).toThrow(/unknown card/i)
  })
})

describe('cashback', () => {
  const withCashback = (amount: number) => {
    const budget = sampleBudgetWithFebruary()
    budget.cardPayments[0].cashback = amount
    return budget
  }

  test('lowers card spending and what is owed, and raises remaining, for the card owner only', () => {
    const before = summarizeMonth(sampleBudget(), JANUARY).byMember
    const after = summarizeMonth(withCashback(baht(400)), JANUARY).byMember

    expect(after.A).toEqual({
      ...before.A,
      cardSpending: baht(15_000),
      remaining: baht(19_000),
      cardOutstanding: baht(14_000),
    })
    expect(after.B).toEqual(before.B)
  })

  test('is shown apart from the spending it lowers', () => {
    expect(cardStatement(withCashback(baht(400)), 'card-a', JANUARY)).toEqual({
      opening: 0,
      spent: baht(15_400),
      cashback: baht(400),
      netSpent: baht(15_000),
      paid: baht(1_000),
      outstanding: baht(14_000),
    })
  })

  test('lowers the balance carried into the next month, not the spending of that month', () => {
    const statement = cardStatement(withCashback(baht(400)), 'card-a', FEBRUARY)
    expect(statement).toMatchObject({ opening: baht(14_000), cashback: 0, netSpent: baht(3_400) })
  })

  test('is part of the total row', () => {
    expect(allCardsStatement(withCashback(baht(400)), JANUARY)).toMatchObject({
      spent: baht(16_800), cashback: baht(400), netSpent: baht(16_400), outstanding: baht(15_400),
    })
  })

  test('a bill covered by payment plus cashback is paid', () => {
    const budget = withCashback(baht(400))
    budget.cardPayments[0].amount = baht(15_000)
    expect(memberCardBills(budget, 'A', JANUARY)[0]).toMatchObject({ netSpent: baht(15_000), isPaid: true })
  })
})

describe('card rows in the list of each member', () => {
  const bills = (budget = sampleBudget(), memberId = 'A', month = JANUARY) =>
    memberCardBills(budget, memberId, month).map((b) => [b.card.id, b.spent, b.outstanding, b.isPaid])

  test('shows only the cards the member owns, with the spending of the month', () => {
    expect(bills()).toEqual([['card-a', baht(15_400), baht(14_400), false]])
    expect(bills(sampleBudget(), 'B')).toEqual([['card-b', baht(1_400), baht(1_400), false]])
  })

  test('the amount leaves out the balance carried from last month', () => {
    expect(bills(sampleBudgetWithFebruary(), 'A', FEBRUARY)).toEqual([
      ['card-a', baht(3_400), baht(17_800), false],
    ])
  })

  test.each([
    ['one satang short', baht(15_400) - 1, false],
    ['in full', baht(15_400), true],
    ['too much', baht(15_500), true],
  ])('paying %s gives isPaid %s', (_, amount, isPaid) => {
    const budget = sampleBudget()
    budget.cardPayments[0].amount = amount
    expect(memberCardBills(budget, 'A', JANUARY)[0].isPaid).toBe(isPaid)
  })

  test('a card with nothing spent and nothing owed has no row', () => {
    expect(bills({ ...sampleBudget(), cardTransactions: [], cardPayments: [] })).toEqual([])
  })

  test('a card with an old balance keeps its row even without new spending', () => {
    const budget = sampleBudget()
    expect(bills(budget, 'A', FEBRUARY)).toEqual([['card-a', 0, baht(14_400), false]])
  })
})
describe('tapping the status of a card row', () => {
  const pay = (budget: Budget, amount: number, cashback = 0): Budget => ({
    ...budget,
    cardPayments: [{ month: JANUARY, cardId: 'card-a', amount, cashback }],
  })
  const statement = (budget: Budget, month = JANUARY) => cardStatement(budget, 'card-a', month)

  test('unpaid: pays everything left, on top of what was already paid', () => {
    const amount = toggledPayment(statement(sampleBudget()))

    expect(amount).toBe(baht(15_400))
    expect(statement(pay(sampleBudget(), amount!)).outstanding).toBe(0)
  })

  test('unpaid: takes cash back off the amount to pay', () => {
    expect(toggledPayment(statement(pay(sampleBudget(), 0, baht(400))))).toBe(baht(15_000))
  })

  test('unpaid: includes the balance carried from earlier months', () => {
    expect(toggledPayment(statement(sampleBudgetWithFebruary(), FEBRUARY))).toBe(baht(17_800))
  })

  test('paid: goes back to the part payment made before, or to nothing', () => {
    const paid = statement(pay(sampleBudget(), baht(15_400)))

    expect(toggledPayment(paid, baht(1_000))).toBe(baht(1_000))
    expect(toggledPayment(paid)).toBe(0)
  })

  test('paid: an earlier payment that covers the whole bill is not a part payment', () => {
    expect(toggledPayment(statement(pay(sampleBudget(), baht(15_400))), baht(15_400))).toBe(0)
  })

  test('cannot be tapped when there is nothing to pay', () => {
    expect(toggledPayment(statement(pay(sampleBudget(), 0, baht(15_400))))).toBeNull()
  })
})

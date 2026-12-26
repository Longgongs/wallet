// The only place where budget figures are calculated. The rules are in CLAUDE.md.
import type { Budget, Card, Entry, MonthKey, Satang } from './types.ts'

/** The nine summary lines, in display order. */
export interface Summary {
  income: Satang
  generalExpense: Satang
  fromSavings: Satang
  cardSpending: Satang
  toSavings: Satang
  remaining: Satang
  unpaidExpense: Satang
  cardOutstanding: Satang
  savingsBalance: Satang
}

export interface MonthSummary {
  byMember: Record<string, Summary>
  total: Summary
}

export interface AccountStatement {
  opening: Satang
  deposits: Satang
  withdrawals: Satang
  closing: Satang
}

export interface CardStatement {
  opening: Satang
  /** Before cashback. */
  spent: Satang
  cashback: Satang
  /** What the month really cost: spent less cashback. */
  netSpent: Satang
  paid: Satang
  outstanding: Satang
}

const sum = (values: Satang[]): Satang => values.reduce((total, value) => total + value, 0)

const sumAmounts = (items: { amount: Satang }[]): Satang => sum(items.map((item) => item.amount))

/** Splits amounts into those before the month and those within it. Later months are ignored. */
function splitByMonth(items: { month: MonthKey; amount: Satang }[], month: MonthKey) {
  return {
    before: sumAmounts(items.filter((item) => item.month < month)),
    during: sumAmounts(items.filter((item) => item.month === month)),
  }
}

export function accountStatement(budget: Budget, accountId: string, month: MonthKey): AccountStatement {
  const account = budget.accounts.find((a) => a.id === accountId)
  if (!account) throw new Error(`Unknown savings account: ${accountId}`)

  const deposits = splitByMonth(budget.entries.filter((e) => e.toAccountId === accountId), month)
  const withdrawals = splitByMonth(budget.entries.filter((e) => e.fromAccountId === accountId), month)
  const opening = account.initialBalance + deposits.before - withdrawals.before

  return {
    opening,
    deposits: deposits.during,
    withdrawals: withdrawals.during,
    closing: opening + deposits.during - withdrawals.during,
  }
}

export function cardStatement(budget: Budget, cardId: string, month: MonthKey): CardStatement {
  const card = budget.cards.find((c) => c.id === cardId)
  if (!card) throw new Error(`Unknown card: ${cardId}`)

  const spent = splitByMonth(budget.cardTransactions.filter((t) => t.cardId === cardId), month)
  const payments = budget.cardPayments.filter((p) => p.cardId === cardId)
  const paid = splitByMonth(payments, month)
  const cashback = splitByMonth(payments.map((p) => ({ month: p.month, amount: p.cashback })), month)
  const opening = card.initialBalance + spent.before - cashback.before - paid.before
  const netSpent = spent.during - cashback.during

  return {
    opening,
    spent: spent.during,
    cashback: cashback.during,
    netSpent,
    paid: paid.during,
    outstanding: opening + netSpent - paid.during,
  }
}

export function allCardsStatement(budget: Budget, month: MonthKey): CardStatement {
  const statements = budget.cards.map((c) => cardStatement(budget, c.id, month))
  return {
    opening: sum(statements.map((s) => s.opening)),
    spent: sum(statements.map((s) => s.spent)),
    cashback: sum(statements.map((s) => s.cashback)),
    netSpent: sum(statements.map((s) => s.netSpent)),
    paid: sum(statements.map((s) => s.paid)),
    outstanding: sum(statements.map((s) => s.outstanding)),
  }
}

/**
 * The month's payment after tapping the status of a card row, or null when there
 * is nothing to pay. An unpaid bill becomes fully paid, carried balance included.
 * A paid one goes back to partPayment, what was paid before it was tapped.
 */
export function toggledPayment({ paid, outstanding }: CardStatement, partPayment: Satang = 0): Satang | null {
  const due = paid + outstanding
  if (due <= 0) return null
  if (outstanding > 0) return due
  return partPayment < due ? partPayment : 0
}

export interface CardBill extends CardStatement {
  card: Card
  /** Nothing is left to pay, carried balance included. */
  isPaid: boolean
}

/**
 * Rows shown among a member's own entries. They are never added to
 * the summary, which already counts the same spending under cardSpending.
 */
export function memberCardBills(budget: Budget, memberId: string, month: MonthKey): CardBill[] {
  return budget.cards
    .filter((card) => card.ownerId === memberId)
    .map((card) => {
      const statement = cardStatement(budget, card.id, month)
      return { card, ...statement, isPaid: statement.outstanding <= 0 }
    })
    .filter((bill) => bill.spent !== 0 || bill.cashback !== 0 || bill.outstanding !== 0)
}

function summarizeMember(budget: Budget, memberId: string, month: MonthKey): Summary {
  const entries = budget.entries.filter((e) => e.memberId === memberId && e.month === month)
  const total = (matches: (entry: Entry) => boolean) => sumAmounts(entries.filter(matches))

  const cards = budget.cards
    .filter((c) => c.ownerId === memberId)
    .map((c) => cardStatement(budget, c.id, month))
  const accounts = budget.accounts
    .filter((a) => a.ownerId === memberId)
    .map((a) => accountStatement(budget, a.id, month))

  const income = total((e) => e.type === 'income')
  const generalExpense = total((e) => e.type === 'expense' && !e.fromAccountId && !e.toAccountId)
  const cardSpending = sum(cards.map((c) => c.netSpent))
  const toSavings = total((e) => e.toAccountId !== null && e.fromAccountId === null)

  return {
    income,
    generalExpense,
    fromSavings: total((e) => e.fromAccountId !== null),
    cardSpending,
    toSavings,
    // fromSavings is left out on purpose: withdrawals are already part of income.
    remaining: income - generalExpense - cardSpending - toSavings,
    unpaidExpense: total((e) => e.type === 'expense' && !e.isSettled),
    cardOutstanding: sum(cards.map((c) => c.outstanding)),
    savingsBalance: sum(accounts.map((a) => a.closing)),
  }
}

export function summarizeMonth(budget: Budget, month: MonthKey): MonthSummary {
  const byMember = Object.fromEntries(
    budget.members.map((m) => [m.id, summarizeMember(budget, m.id, month)]),
  )
  const totalOf = (line: keyof Summary) => sum(Object.values(byMember).map((s) => s[line]))

  return {
    byMember,
    total: {
      income: totalOf('income'),
      generalExpense: totalOf('generalExpense'),
      fromSavings: totalOf('fromSavings'),
      cardSpending: totalOf('cardSpending'),
      toSavings: totalOf('toSavings'),
      remaining: totalOf('remaining'),
      unpaidExpense: totalOf('unpaidExpense'),
      cardOutstanding: totalOf('cardOutstanding'),
      savingsBalance: totalOf('savingsBalance'),
    },
  }
}

// Fictional figures from CLAUDE.md. Never put real financial data here.
import type { Budget, CardTemplate, CardTransaction, Entry, EntryTemplate, Repeat, Series } from '../domain/types.ts'

export const JANUARY = '2027-01-01'
export const FEBRUARY = '2027-02-01'

const baht = (amount: number) => amount * 100

const once: Repeat = { kind: 'once' }
const monthly: Repeat = { kind: 'monthly' }
const installment = (no: number, total: number): Repeat => ({ kind: 'installment', no, total })

const entry = (
  id: string,
  memberId: string,
  type: Entry['type'],
  description: string,
  amount: number,
  isSettled: boolean,
  repeat: Repeat,
  accounts: { from?: string; to?: string } = {},
): Entry => ({
  id,
  month: JANUARY,
  seriesId: repeat.kind === 'once' ? null : id,
  memberId,
  type,
  description,
  target: repeat.kind === 'monthly' ? baht(amount) : null,
  amount: baht(amount),
  isSettled,
  fromAccountId: accounts.from ?? null,
  toAccountId: accounts.to ?? null,
  repeat,
})

const spend = (
  id: string,
  month: string,
  cardId: string,
  description: string,
  amount: number,
  repeat: Repeat,
  seriesId = repeat.kind === 'once' ? null : id,
): CardTransaction => ({ id, month, seriesId, cardId, description, amount: baht(amount), repeat })

/** One series for each repeating item, starting in January and named after it. */
function entrySeries(entries: Entry[]): Series<EntryTemplate>[] {
  return entries.flatMap(({ id, month, seriesId, isSettled: _settled, ...template }) =>
    seriesId === id ? [{ id, startMonth: month, endMonth: null, template }] : [],
  )
}

function cardSeries(transactions: CardTransaction[]): Series<CardTemplate>[] {
  return transactions.flatMap(({ id, month, seriesId, ...template }) =>
    seriesId === id ? [{ id, startMonth: month, endMonth: null, template }] : [],
  )
}

/** The worked example: one month, two members. Returns a fresh copy. */
export function sampleBudget(): Budget {
  const entries = [
    entry('a-salary', 'A', 'income', 'เงินเดือน', 50_000, true, monthly),
    entry('a-withdraw', 'A', 'income', 'ดึงเงินเก็บมาจ่ายเบี้ยประกัน', 12_000, true, once, { from: 'savings-a' }),
    entry('a-house', 'A', 'expense', 'ค่าบ้าน', 15_000, false, monthly),
    entry('a-food', 'A', 'expense', 'ค่าอาหาร', 8_000, false, monthly),
    entry('a-save', 'A', 'expense', 'เงินเก็บ', 5_000, false, monthly, { to: 'savings-b' }),
    entry('a-repair', 'A', 'expense', 'ซ่อมบ้าน จ่ายตรงจากเงินเก็บ', 2_000, false, once, { from: 'savings-a' }),
    entry('b-salary', 'B', 'income', 'เงินเดือน', 40_000, true, monthly),
    entry('b-parents', 'B', 'expense', 'ให้พ่อแม่', 3_000, true, monthly),
    entry('b-save', 'B', 'expense', 'เงินเก็บ', 4_000, false, monthly, { to: 'savings-b' }),
    entry('b-car', 'B', 'expense', 'เงินเก็บซื้อรถ', 6_000, false, monthly, { to: 'car-b' }),
  ]
  const cardTransactions = [
    spend('a-streaming', JANUARY, 'card-a', 'สตรีมมิง', 400, monthly),
    spend('a-phone', JANUARY, 'card-a', 'โทรศัพท์', 3_000, installment(2, 10)),
    spend('a-insurance', JANUARY, 'card-a', 'เบี้ยประกัน', 12_000, once),
    spend('b-accident', JANUARY, 'card-b', 'ประกันอุบัติเหตุ', 500, monthly),
    spend('b-clothes', JANUARY, 'card-b', 'เสื้อผ้า', 900, installment(3, 3)),
  ]

  return {
    months: [JANUARY],
    members: [
      { id: 'A', name: 'A' },
      { id: 'B', name: 'B' },
    ],
    accounts: [
      { id: 'savings-a', name: 'สะสม A', ownerId: 'A', initialBalance: baht(100_000), isActive: true },
      { id: 'savings-b', name: 'สะสม B', ownerId: 'B', initialBalance: baht(20_000), isActive: true },
      { id: 'car-b', name: 'ซื้อรถ B', ownerId: 'B', initialBalance: baht(10_000), isActive: true },
    ],
    cards: [
      { id: 'card-a', name: 'บัตร A', ownerId: 'A', dueDay: 10, initialBalance: 0, isActive: true },
      { id: 'card-b', name: 'บัตร B', ownerId: 'B', dueDay: 20, initialBalance: 0, isActive: true },
    ],
    entries,
    cardTransactions,
    cardPayments: [{ month: JANUARY, cardId: 'card-a', amount: baht(1_000), cashback: 0 }],
    entrySeries: entrySeries(entries),
    cardSeries: cardSeries(cardTransactions),
  }
}

/** The worked example plus the card items carried into February, nothing paid. */
export function sampleBudgetWithFebruary(): Budget {
  const budget = sampleBudget()
  budget.months.push(FEBRUARY)
  budget.cardTransactions.push(
    spend('a-streaming-2', FEBRUARY, 'card-a', 'สตรีมมิง', 400, monthly, 'a-streaming'),
    spend('a-phone-2', FEBRUARY, 'card-a', 'โทรศัพท์', 3_000, installment(3, 10), 'a-phone'),
    spend('b-accident-2', FEBRUARY, 'card-b', 'ประกันอุบัติเหตุ', 500, monthly, 'b-accident'),
  )
  return budget
}

/** Two filled months for trying out the screens before a database exists. */
export function demoBudget(): Budget {
  const budget = sampleBudgetWithFebruary()
  const february = budget.entries
    .filter((e) => e.repeat.kind === 'monthly')
    .map((e) => ({ ...e, id: `${e.id}-2`, month: FEBRUARY, isSettled: false }))
  budget.entries.push(...february)
  return budget
}

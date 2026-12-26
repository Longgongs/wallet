// Turns database rows into a Budget, and the difference between two budgets into
// rows to save. The only place that converts between baht and satang amounts.
import { toSatang } from '../domain/money.ts'
import type {
  Budget,
  Card,
  CardPayment,
  CardTemplate,
  CardTransaction,
  Entry,
  EntryTemplate,
  MonthKey,
  Repeat,
  Satang,
  SavingsAccount,
  Series,
} from '../domain/types.ts'

/** The API sends numeric columns as numbers, and we send them as text. */
type Numeric = number | string

interface RepeatColumns {
  repeat: Repeat['kind']
  installment_no: number | null
  installment_total: number | null
}

interface EntryColumns extends RepeatColumns {
  member_id: string
  type: Entry['type']
  description: string
  target: Numeric | null
  amount: Numeric
  from_account_id: string | null
  to_account_id: string | null
}

interface CardColumns extends RepeatColumns {
  card_id: string
  description: string
  amount: Numeric
}

interface SeriesColumns {
  id: string
  start_month: MonthKey
  end_month: MonthKey | null
}

interface MonthlyColumns {
  id: string
  month_id: string
  series_id: string | null
}

interface OwnedColumns {
  id: string
  name: string
  owner_id: string
  initial_balance: Numeric
  is_active: boolean
}

export interface Tables {
  months: { id: string; month: MonthKey }[]
  members: { id: string; user_id: string | null; display_name: string }[]
  savings_accounts: OwnedColumns[]
  cards: (OwnedColumns & { due_day: number | null })[]
  entries: (MonthlyColumns & EntryColumns & { is_settled: boolean })[]
  card_transactions: (MonthlyColumns & CardColumns)[]
  card_payments: { month_id: string; card_id: string; amount: Numeric; cashback: Numeric }[]
  entry_series: (SeriesColumns & EntryColumns)[]
  card_series: (SeriesColumns & CardColumns)[]
}

type Row = Record<string, unknown>

interface TableChanges {
  insert?: Row[]
  /** The id and the changed columns only. */
  update?: Row[]
  delete?: string[]
}

/** The argument of save_changes in the database. */
export type Changes = {
  [Table in
    | 'savings_accounts'
    | 'cards'
    | 'entry_series'
    | 'card_series'
    | 'entries'
    | 'card_transactions']?: TableChanges
} & { card_payments?: Row[] }

export function fromSatang(satang: Satang): string {
  const digits = String(Math.abs(satang)).padStart(3, '0')
  return `${satang < 0 ? '-' : ''}${digits.slice(0, -2)}.${digits.slice(-2)}`
}

const toRepeat = (row: RepeatColumns): Repeat =>
  row.repeat === 'installment'
    ? { kind: 'installment', no: row.installment_no!, total: row.installment_total! }
    : { kind: row.repeat }

const fromRepeat = (repeat: Repeat): RepeatColumns => ({
  repeat: repeat.kind,
  installment_no: repeat.kind === 'installment' ? repeat.no : null,
  installment_total: repeat.kind === 'installment' ? repeat.total : null,
})

const toEntryTemplate = (row: EntryColumns): EntryTemplate => ({
  memberId: row.member_id,
  type: row.type,
  description: row.description,
  target: row.target === null ? null : toSatang(row.target),
  amount: toSatang(row.amount),
  fromAccountId: row.from_account_id,
  toAccountId: row.to_account_id,
  repeat: toRepeat(row),
})

const fromEntryTemplate = (entry: EntryTemplate): EntryColumns => ({
  member_id: entry.memberId,
  type: entry.type,
  description: entry.description,
  target: entry.target === null ? null : fromSatang(entry.target),
  amount: fromSatang(entry.amount),
  from_account_id: entry.fromAccountId,
  to_account_id: entry.toAccountId,
  ...fromRepeat(entry.repeat),
})

const toCardTemplate = (row: CardColumns): CardTemplate => ({
  cardId: row.card_id,
  description: row.description,
  amount: toSatang(row.amount),
  repeat: toRepeat(row),
})

const fromCardTemplate = (item: CardTemplate): CardColumns => ({
  card_id: item.cardId,
  description: item.description,
  amount: fromSatang(item.amount),
  ...fromRepeat(item.repeat),
})

const toOwned = (row: OwnedColumns): SavingsAccount => ({
  id: row.id,
  name: row.name,
  ownerId: row.owner_id,
  initialBalance: toSatang(row.initial_balance),
  isActive: row.is_active,
})

const fromOwned = (item: SavingsAccount | Card): OwnedColumns => ({
  id: item.id,
  name: item.name,
  owner_id: item.ownerId,
  initial_balance: fromSatang(item.initialBalance),
  is_active: item.isActive,
})

const fromSeries = <T>({ id, startMonth, endMonth }: Series<T>): SeriesColumns => ({
  id,
  start_month: startMonth,
  end_month: endMonth,
})

export function toBudget(tables: Tables): Budget {
  const months = new Map(tables.months.map((m) => [m.id, m.month]))
  const monthOf = (id: string): MonthKey => {
    const month = months.get(id)
    if (!month) throw new Error(`Unknown month: ${id}`)
    return month
  }
  const monthly = (row: MonthlyColumns) => ({ id: row.id, month: monthOf(row.month_id), seriesId: row.series_id })
  const toSeries = <T>(row: SeriesColumns, template: T): Series<T> => ({
    id: row.id,
    startMonth: row.start_month,
    endMonth: row.end_month,
    template,
  })

  return {
    months: [...months.values()].sort(),
    members: tables.members.map((m) => ({ id: m.id, name: m.display_name })),
    accounts: tables.savings_accounts.map(toOwned),
    cards: tables.cards.map((row) => ({ ...toOwned(row), dueDay: row.due_day })),
    entries: tables.entries.map((row) => ({ ...monthly(row), ...toEntryTemplate(row), isSettled: row.is_settled })),
    cardTransactions: tables.card_transactions.map((row) => ({ ...monthly(row), ...toCardTemplate(row) })),
    cardPayments: tables.card_payments.map((row) => ({
      month: monthOf(row.month_id),
      cardId: row.card_id,
      amount: toSatang(row.amount),
      cashback: toSatang(row.cashback),
    })),
    entrySeries: tables.entry_series.map((row) => toSeries(row, toEntryTemplate(row))),
    cardSeries: tables.card_series.map((row) => toSeries(row, toCardTemplate(row))),
  }
}

/** The keys and the columns that differ, or null when none do. */
function changedColumns(before: object, after: object, keys: string[]): Row | null {
  const old = before as Row
  const changed = Object.entries(after).filter(([column, value]) => old[column] !== value)
  if (changed.length === 0) return null
  const next = after as Row
  return { ...Object.fromEntries(keys.map((key) => [key, next[key]])), ...Object.fromEntries(changed) }
}

function compare<T extends { id: string }>(before: T[], after: T[], toRow: (item: T) => object): TableChanges | null {
  const old = new Map(before.map((item) => [item.id, item]))
  const kept = new Set(after.map((item) => item.id))
  const changes: TableChanges = {}

  const inserted = after.filter((item) => !old.has(item.id)).map((item) => toRow(item) as Row)
  const updated = after.flatMap<Row>((item) => {
    const previous = old.get(item.id)
    if (!previous || previous === item) return []
    return changedColumns(toRow(previous), toRow(item), ['id']) ?? []
  })
  const deleted = before.filter((item) => !kept.has(item.id)).map((item) => item.id)

  if (inserted.length > 0) changes.insert = inserted
  if (updated.length > 0) changes.update = updated
  if (deleted.length > 0) changes.delete = deleted
  return Object.keys(changes).length > 0 ? changes : null
}

/** What to save to get from one budget to the other. Empty when they are the same. */
export function changesBetween(before: Budget, after: Budget, monthIds: Map<MonthKey, string>): Changes {
  const monthIdOf = (month: MonthKey): string => {
    const id = monthIds.get(month)
    if (!id) throw new Error(`Unknown month: ${month}`)
    return id
  }
  const monthly = (item: Entry | CardTransaction): MonthlyColumns => ({
    id: item.id,
    month_id: monthIdOf(item.month),
    series_id: item.seriesId,
  })
  const paymentRow = (p: CardPayment) => ({
    month_id: monthIdOf(p.month),
    card_id: p.cardId,
    amount: fromSatang(p.amount),
    cashback: fromSatang(p.cashback),
  })
  const payments = after.cardPayments.flatMap<Row>((payment) => {
    const old = before.cardPayments.find((p) => p.month === payment.month && p.cardId === payment.cardId)
    if (!old) return paymentRow(payment)
    return changedColumns(paymentRow(old), paymentRow(payment), ['month_id', 'card_id']) ?? []
  })

  const all = {
    savings_accounts: compare(before.accounts, after.accounts, fromOwned),
    cards: compare(before.cards, after.cards, (c) => ({ ...fromOwned(c), due_day: c.dueDay })),
    entry_series: compare(before.entrySeries, after.entrySeries, (s) => ({
      ...fromSeries(s),
      ...fromEntryTemplate(s.template),
    })),
    card_series: compare(before.cardSeries, after.cardSeries, (s) => ({
      ...fromSeries(s),
      ...fromCardTemplate(s.template),
    })),
    entries: compare(before.entries, after.entries, (e) => ({
      ...monthly(e),
      ...fromEntryTemplate(e),
      is_settled: e.isSettled,
    })),
    card_transactions: compare(before.cardTransactions, after.cardTransactions, (t) => ({
      ...monthly(t),
      ...fromCardTemplate(t),
    })),
    card_payments: payments.length > 0 ? payments : null,
  }
  return Object.fromEntries(Object.entries(all).filter(([, changes]) => changes !== null))
}

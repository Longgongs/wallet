/** Integer number of satang (1 baht = 100 satang). */
export type Satang = number

/** First day of a month as an ISO date, e.g. "2027-01-01". Sorts as text. */
export type MonthKey = string

export type Repeat =
  | { kind: 'once' }
  | { kind: 'monthly' }
  | { kind: 'installment'; no: number; total: number }

/** Produces one copy of a repeating item for each month from startMonth on. */
export interface Series<Template> {
  id: string
  startMonth: MonthKey
  /** The last month with a copy. Null while it has not been cancelled. */
  endMonth: MonthKey | null
  /** What a new copy looks like. Installment numbers are those of startMonth. */
  template: Template
}

export interface Member {
  id: string
  name: string
}

export interface SavingsAccount {
  id: string
  name: string
  ownerId: string
  /** Balance before the first month in the system. */
  initialBalance: Satang
  isActive: boolean
}

export interface Card {
  id: string
  name: string
  ownerId: string
  /** Day of the month the bill is due. */
  dueDay: number | null
  /** Unpaid balance before the first month in the system. */
  initialBalance: Satang
  isActive: boolean
}

export interface Entry {
  id: string
  month: MonthKey
  /** The series this is a copy of. Null when it does not repeat. */
  seriesId: string | null
  /** Who receives or pays the money, not who owns the savings account. */
  memberId: string
  type: 'income' | 'expense'
  description: string
  /** Reference figure only. Never used in a calculation. */
  target: Satang | null
  amount: Satang
  isSettled: boolean
  fromAccountId: string | null
  toAccountId: string | null
  repeat: Repeat
}

export interface CardTransaction {
  id: string
  month: MonthKey
  /** The series this is a copy of. Null when it does not repeat. */
  seriesId: string | null
  cardId: string
  description: string
  amount: Satang
  repeat: Repeat
}

export type EntryTemplate = Omit<Entry, 'id' | 'month' | 'seriesId' | 'isSettled'>
export type CardTemplate = Omit<CardTransaction, 'id' | 'month' | 'seriesId'>

export interface CardPayment {
  month: MonthKey
  cardId: string
  amount: Satang
  /** Given back by the bank this month. Lowers both spending and what is owed. */
  cashback: Satang
}

export interface Budget {
  /** Every month that exists, in order. */
  months: MonthKey[]
  members: Member[]
  accounts: SavingsAccount[]
  cards: Card[]
  entries: Entry[]
  cardTransactions: CardTransaction[]
  cardPayments: CardPayment[]
  entrySeries: Series<EntryTemplate>[]
  cardSeries: Series<CardTemplate>[]
}

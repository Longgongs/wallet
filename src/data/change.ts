// What a change made on the screen does to the budget. Saving the result is up to sync.ts.
import { deleteItem, saveItem } from '../domain/recurring.ts'
import type { Scope } from '../domain/recurring.ts'
import type {
  Budget,
  Card,
  CardPayment,
  CardTemplate,
  CardTransaction,
  Entry,
  EntryTemplate,
  SavingsAccount,
} from '../domain/types.ts'

/** The scope only matters for items that repeat. */
export type Change =
  | { type: 'saveEntry'; entry: Entry; scope: Scope }
  | { type: 'deleteEntry'; id: string; scope: Scope }
  | { type: 'toggleSettled'; id: string }
  | { type: 'saveCardTransaction'; transaction: CardTransaction; scope: Scope }
  | { type: 'deleteCardTransaction'; id: string; scope: Scope }
  | { type: 'setCardPayment'; payment: CardPayment }
  | { type: 'saveCard'; card: Card }
  | { type: 'saveAccount'; account: SavingsAccount }

/** A version 4 UUID. crypto.randomUUID is unavailable over plain http on a phone. */
export function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5')
}

const upsert = <T extends { id: string }>(items: T[], item: T): T[] =>
  items.some((other) => other.id === item.id)
    ? items.map((other) => (other.id === item.id ? item : other))
    : [...items, item]

const entryKind = {
  toTemplate: ({ id: _id, month: _month, seriesId: _series, isSettled: _settled, ...template }: Entry): EntryTemplate =>
    template,
  newItem: ({ repeat: _repeat, ...fields }: EntryTemplate) => ({ ...fields, isSettled: false }),
}

const cardKind = {
  toTemplate: ({ id: _id, month: _month, seriesId: _series, ...template }: CardTransaction): CardTemplate => template,
  newItem: ({ repeat: _repeat, ...fields }: CardTemplate) => fields,
}

export function applyChange(budget: Budget, change: Change): Budget {
  const { months } = budget
  const entries = { items: budget.entries, series: budget.entrySeries }
  const cards = { items: budget.cardTransactions, series: budget.cardSeries }
  const withEntries = ({ items, series }: typeof entries) => ({ ...budget, entries: items, entrySeries: series })
  const withCards = ({ items, series }: typeof cards) => ({ ...budget, cardTransactions: items, cardSeries: series })

  switch (change.type) {
    case 'saveEntry':
      return withEntries(saveItem(entries, change.entry, { scope: change.scope, months, newId, kind: entryKind }))
    case 'deleteEntry':
      return withEntries(deleteItem(entries, change.id, change.scope))
    case 'toggleSettled':
      return {
        ...budget,
        entries: budget.entries.map((e) => (e.id === change.id ? { ...e, isSettled: !e.isSettled } : e)),
      }
    case 'saveCardTransaction':
      return withCards(saveItem(cards, change.transaction, { scope: change.scope, months, newId, kind: cardKind }))
    case 'deleteCardTransaction':
      return withCards(deleteItem(cards, change.id, change.scope))
    case 'setCardPayment': {
      const { payment } = change
      const others = budget.cardPayments.filter((p) => p.month !== payment.month || p.cardId !== payment.cardId)
      return { ...budget, cardPayments: [...others, payment] }
    }
    case 'saveCard':
      return { ...budget, cards: upsert(budget.cards, change.card) }
    case 'saveAccount':
      return { ...budget, accounts: upsert(budget.accounts, change.account) }
  }
}

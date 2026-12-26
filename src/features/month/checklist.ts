import type { CardBill } from '../../domain/budget.ts'
import type { Entry } from '../../domain/types.ts'

export type ChecklistRow = { kind: 'entry'; entry: Entry } | { kind: 'card'; bill: CardBill }

export interface Checklist {
  toReceive: ChecklistRow[]
  toPay: ChecklistRow[]
  done: ChecklistRow[]
}

/** Sorts one member's entries and card bills by what is still left to do. */
export function checklist(entries: Entry[], bills: CardBill[]): Checklist {
  const entryRows = (type: Entry['type'], isSettled: boolean) =>
    entries.filter((e) => e.type === type && e.isSettled === isSettled).map((entry) => ({ kind: 'entry' as const, entry }))
  const cardRows = (isPaid: boolean) =>
    bills.filter((b) => b.isPaid === isPaid).map((bill) => ({ kind: 'card' as const, bill }))

  return {
    toReceive: entryRows('income', false),
    toPay: [...entryRows('expense', false), ...cardRows(false)],
    done: [...entryRows('income', true), ...entryRows('expense', true), ...cardRows(true)],
  }
}

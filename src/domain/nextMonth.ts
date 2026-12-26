// What creating the next month will bring, for review before confirming.
// The database does the creating: keep this in step with create_next_month there.
import { addMonths, repeatAt } from './recurring.ts'
import type { Budget, CardTemplate, CardTransaction, Entry, EntryTemplate, MonthKey } from './types.ts'

/** Why an item of the latest month will not be in the next one. */
export type EndReason = 'once' | 'paidOff' | 'retiredCard' | 'cancelled'

export interface PlannedEntry extends EntryTemplate {
  seriesId: string
  /** The name of the savings account it uses, when that has been retired. */
  retiredAccount: string | null
}

export interface PlannedCardItem extends CardTemplate {
  seriesId: string
}

interface Ending<Item> {
  item: Item
  reason: EndReason
}

export interface NextMonthPlan {
  month: MonthKey
  entries: PlannedEntry[]
  cardItems: PlannedCardItem[]
  endingEntries: Ending<Entry>[]
  endingCardItems: Ending<CardTransaction>[]
}

export function planNextMonth(budget: Budget): NextMonthPlan {
  const latest = budget.months[budget.months.length - 1]
  const month = addMonths(latest, 1)
  const isRetired = (cardId: string) => budget.cards.some((c) => c.id === cardId && !c.isActive)

  const entries = budget.entrySeries.flatMap((series): PlannedEntry[] => {
    const repeat = repeatAt(series, month)
    if (!repeat) return []
    const { template } = series
    const accountId = template.fromAccountId ?? template.toAccountId
    const retired = budget.accounts.find((a) => a.id === accountId && !a.isActive)
    return [{ ...template, repeat, seriesId: series.id, retiredAccount: retired?.name ?? null }]
  })

  const cardItems = budget.cardSeries.flatMap((series): PlannedCardItem[] => {
    const repeat = repeatAt(series, month)
    if (!repeat || (repeat.kind === 'monthly' && isRetired(series.template.cardId))) return []
    return [{ ...series.template, repeat, seriesId: series.id }]
  })

  function reasonOf({ repeat }: Entry | CardTransaction, cardId?: string): EndReason {
    if (repeat.kind === 'once') return 'once'
    if (repeat.kind === 'installment' && repeat.no >= repeat.total) return 'paidOff'
    return repeat.kind === 'monthly' && cardId && isRetired(cardId) ? 'retiredCard' : 'cancelled'
  }
  const isEnding = (item: Entry | CardTransaction, planned: { seriesId: string }[]) =>
    item.month === latest && !planned.some((p) => p.seriesId === item.seriesId)

  return {
    month,
    entries,
    cardItems,
    endingEntries: budget.entries
      .filter((e) => isEnding(e, entries))
      .map((item) => ({ item, reason: reasonOf(item) })),
    endingCardItems: budget.cardTransactions
      .filter((t) => isEnding(t, cardItems))
      .map((item) => ({ item, reason: reasonOf(item, item.cardId) })),
  }
}

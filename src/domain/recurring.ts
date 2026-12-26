// Items that repeat. Each month holds its own copy, and a series remembers what
// the next copy should look like, so changing one month never affects the others
// unless asked to. The rules are in CLAUDE.md.
import type { MonthKey, Repeat, Series } from './types.ts'

/** Which months an edit or a deletion of a repeating item applies to. */
export type Scope = 'this' | 'future'

export interface SeriesItem {
  id: string
  month: MonthKey
  /** Null for an item that does not repeat. */
  seriesId: string | null
  repeat: Repeat
}

export interface Ledger<Item extends SeriesItem, Template extends { repeat: Repeat }> {
  items: Item[]
  series: Series<Template>[]
}

interface SaveOptions<Item, Template> {
  scope: Scope
  /** Every month that exists, in order. */
  months: MonthKey[]
  newId: () => string
  kind: {
    toTemplate: (item: Item) => Template
    /** The fields of a fresh copy, apart from those in SeriesItem. */
    newItem: (template: Template) => Omit<Item, keyof SeriesItem>
  }
}

const monthNumber = (month: MonthKey) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1

export function addMonths(month: MonthKey, count: number): MonthKey {
  const number = monthNumber(month) + count
  return `${Math.floor(number / 12)}-${String((number % 12) + 1).padStart(2, '0')}-01`
}

/** How the series repeats in the given month, or null when it has no copy there. */
export function repeatAt(series: Series<{ repeat: Repeat }>, month: MonthKey): Repeat | null {
  if (month < series.startMonth || (series.endMonth !== null && month > series.endMonth)) return null

  const { repeat } = series.template
  if (repeat.kind !== 'installment') return repeat
  const no = repeat.no + monthNumber(month) - monthNumber(series.startMonth)
  return no <= repeat.total ? { ...repeat, no } : null
}

export function isSameRepeat(a: Repeat, b: Repeat): boolean {
  if (a.kind === 'installment' && b.kind === 'installment') return a.no === b.no && a.total === b.total
  return a.kind === b.kind
}

const endBefore = <T>(series: Series<T>, month: MonthKey): Series<T> => {
  const last = addMonths(month, -1)
  return { ...series, endMonth: series.endMonth !== null && series.endMonth < last ? series.endMonth : last }
}

const upsert = <T extends { id: string }>(items: T[], item: T): T[] =>
  items.some((other) => other.id === item.id)
    ? items.map((other) => (other.id === item.id ? item : other))
    : [...items, item]

export function saveItem<Item extends SeriesItem, Template extends { repeat: Repeat }>(
  { items, series }: Ledger<Item, Template>,
  item: Item,
  { scope, months, newId, kind }: SaveOptions<Item, Template>,
): Ledger<Item, Template> {
  const previous = items.find((i) => i.id === item.id)
  const old = series.find((s) => s.id === previous?.seriesId)

  // How an item repeats is always about the months ahead, whatever the scope.
  if (old && previous && scope === 'this' && isSameRepeat(previous.repeat, item.repeat)) {
    return { items: upsert(items, item), series }
  }

  if (item.repeat.kind === 'once') {
    return {
      items: upsert(items, { ...item, seriesId: null }).filter(
        (i) => !old || i.seriesId !== old.id || i.month < item.month,
      ),
      series: old ? series.map((s) => (s.id === old.id ? endBefore(s, item.month) : s)) : series,
    }
  }

  const template = kind.toTemplate(item)
  const next: Series<Template> = {
    id: old?.id ?? newId(),
    startMonth: item.month,
    endMonth: old?.endMonth ?? null,
    template,
  }

  const saved = upsert(items, { ...item, seriesId: next.id })
  const isLaterCopy = (i: Item) => i.seriesId === next.id && i.month > item.month
  const kept = saved.filter((i) => !isLaterCopy(i) || repeatAt(next, i.month))
  const updated = kept.map((i) =>
    isLaterCopy(i) ? { ...i, ...template, repeat: repeatAt(next, i.month) ?? i.repeat } : i,
  )

  const added = months
    .filter((month) => month > item.month && !updated.some((i) => i.seriesId === next.id && i.month === month))
    // A month the old series reached but has no copy was removed on purpose.
    .filter((month) => !old || (month >= old.startMonth && !repeatAt(old, month)))
    .flatMap((month) => {
      const repeat = repeatAt(next, month)
      return repeat ? [{ ...kind.newItem(template), id: newId(), month, seriesId: next.id, repeat } as Item] : []
    })

  return { items: [...updated, ...added], series: upsert(series, next) }
}

export function deleteItem<Item extends SeriesItem, Template extends { repeat: Repeat }>(
  { items, series }: Ledger<Item, Template>,
  id: string,
  scope: Scope,
): Ledger<Item, Template> {
  const item = items.find((i) => i.id === id)
  if (!item || item.seriesId === null || scope === 'this') {
    return { items: items.filter((i) => i.id !== id), series }
  }
  return {
    items: items.filter((i) => i.seriesId !== item.seriesId || i.month < item.month),
    series: series.map((s) => (s.id === item.seriesId ? endBefore(s, item.month) : s)),
  }
}

// Adds a month before the latest one. It starts empty: nothing is carried into it,
// and the months that exist stay as they are. The rules are in CLAUDE.md.
import type { MonthKey } from './types.ts'

export type PastMonthProblem = 'exists' | 'notPast'

/** Why the month cannot be added as a past one, or null when it can. */
export function pastMonthProblem(months: MonthKey[], month: MonthKey): PastMonthProblem | null {
  if (months.includes(month)) return 'exists'
  // Later months come from create_next_month, which also brings the repeating items.
  return month < months[months.length - 1] ? null : 'notPast'
}

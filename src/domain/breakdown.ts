import type { Summary } from './budget.ts'
import type { Satang } from './types.ts'

export interface IncomePart {
  line: 'generalExpense' | 'cardSpending' | 'toSavings' | 'remaining'
  amount: Satang
  /** Width in the bar, from 0 to 1. For drawing only. */
  share: number
}

/** Where the income went. A part below zero, such as overspending, takes no space. */
export function incomeBreakdown(summary: Summary): IncomePart[] {
  const lines = ['generalExpense', 'cardSpending', 'toSavings', 'remaining'] as const
  const whole = lines.reduce((sum, line) => sum + Math.max(summary[line], 0), 0)
  return lines.map((line) => ({
    line,
    amount: summary[line],
    share: whole === 0 ? 0 : Math.max(summary[line], 0) / whole,
  }))
}

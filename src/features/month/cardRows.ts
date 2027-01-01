import { cardStatement } from '../../domain/budget.ts'
import type { Budget, MonthKey } from '../../domain/types.ts'

/** A retired card stays visible for as long as it has figures. */
export const cardRows = (budget: Budget, month: MonthKey) =>
  budget.cards
    .map((card) => ({ card, statement: cardStatement(budget, card.id, month) }))
    .filter(({ card, statement }) => card.isActive || Object.values(statement).some((v) => v !== 0))

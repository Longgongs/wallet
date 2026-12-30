import type { Card, SavingsAccount } from '../../domain/types.ts'

/** The database allows each account name once. */
export const isAccountNameTaken = (accounts: SavingsAccount[], account: SavingsAccount): boolean =>
  accounts.some((a) => a.id !== account.id && a.name === account.name)

/** Each member may use a card name once. */
export const isCardNameTaken = (cards: Card[], card: Card): boolean =>
  cards.some((c) => c.id !== card.id && c.name === card.name && c.ownerId === card.ownerId)

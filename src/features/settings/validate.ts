import type { Card, SavingsAccount } from '../../domain/types.ts'

/** The database allows each account name once. */
export const isAccountNameTaken = (accounts: SavingsAccount[], account: SavingsAccount): boolean =>
  accounts.some((a) => a.id !== account.id && a.name === account.name)

/** Each member may use a card name once. */
export const isCardNameTaken = (cards: Card[], card: Card): boolean =>
  cards.some((c) => c.id !== card.id && c.name === card.name && c.ownerId === card.ownerId)

export function readDueDay(text: string): { ok: true; day: number | null } | { ok: false } {
  const trimmed = text.trim()
  if (trimmed === '') return { ok: true, day: null }
  const day = /^\d{1,2}$/.test(trimmed) ? Number(trimmed) : 0
  return day >= 1 && day <= 31 ? { ok: true, day } : { ok: false }
}

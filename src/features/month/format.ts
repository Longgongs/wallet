import { toSatang } from '../../domain/money.ts'
import type { Card, Entry, Member, MonthKey, Repeat, Satang } from '../../domain/types.ts'

export type ParsedAmount = { ok: true; satang: Satang } | { ok: false; error: string }

/** The database column is numeric(12, 2): ten digits before the decimal point. */
const MAX_WHOLE_DIGITS = 10

export function parseAmountInput(text: string): ParsedAmount {
  const cleaned = text.replace(/[,\s]/g, '')
  if (cleaned === '') return { ok: false, error: 'กรอกจำนวนเงิน' }

  const match = /^(-?)(\d*)(?:\.(\d*))?$/.exec(cleaned)
  if (!match || !(match[2] || match[3])) {
    return { ok: false, error: 'กรอกเป็นตัวเลข เช่น 1500 หรือ 1500.50' }
  }

  const [, sign, whole, fraction = ''] = match
  if (sign) return { ok: false, error: 'จำนวนเงินต้องไม่ติดลบ' }
  if (fraction.length > 2) return { ok: false, error: 'ทศนิยมได้ไม่เกิน 2 ตำแหน่ง' }
  if (whole.replace(/^0+/, '').length > MAX_WHOLE_DIGITS) return { ok: false, error: 'จำนวนเงินมากเกินไป' }

  return { ok: true, satang: toSatang(`${whole || '0'}.${fraction.padEnd(2, '0')}`) }
}

/**
 * Puts thousands separators in an amount while it is being typed, and says where the
 * caret belongs afterwards. Text that is not an amount is left alone.
 */
export function groupDigits(raw: string, rawCaret: number, deletedForward = false): { text: string; caret: number } {
  const match = /^(\d*)(\.\d*)?$/.exec(raw.replace(/[,\s]/g, ''))
  if (!match) return { text: raw, caret: rawCaret }

  const [, whole, fraction = ''] = match
  const text = whole.replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+$)/g, ',') + fraction

  // Keep the same digits to the right of the caret.
  let remaining = raw.slice(rawCaret).replace(/[,\s]/g, '').length
  let caret = text.length
  while (caret > 0 && remaining > 0) {
    caret--
    if (text[caret] !== ',') remaining--
  }
  // Beside a comma, stay on the side that lets the next key press delete a digit.
  if (text[caret - 1] === ',' && !deletedForward) caret--
  return { text, caret }
}

export const MONTHS = [
  'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
  'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม',
]

export function monthLabel(month: MonthKey): string {
  const [year, number] = month.split('-')
  return `${MONTHS[Number(number) - 1]} ${year}`
}

/** The month of the given day, or the closest one that exists. */
export function startingMonth(months: MonthKey[], today: Date): MonthKey {
  const current = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-01`
  return months.findLast((month) => month <= current) ?? months[0]
}

export function repeatLabel(repeat: Repeat): string {
  switch (repeat.kind) {
    case 'once':
      return 'ครั้งเดียว'
    case 'monthly':
      return 'ทุกเดือน'
    case 'installment':
      return `งวดที่ ${repeat.no} จาก ${repeat.total}`
  }
}

/** Two members may have cards of the same name. */
export const cardLabel = (card: Card, members: Member[]) =>
  `${card.name}(${members.find((m) => m.id === card.ownerId)?.name ?? ''})`

export const typeLabel = (type: Entry['type']) => (type === 'income' ? 'รายได้' : 'รายจ่าย')

export function statusLabel(type: Entry['type'], isSettled: boolean): string {
  if (type === 'income') return isSettled ? 'ได้รับแล้ว' : 'ยังไม่ได้รับ'
  return isSettled ? 'จ่ายแล้ว' : 'ยังไม่จ่าย'
}

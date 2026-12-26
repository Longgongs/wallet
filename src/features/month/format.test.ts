import { describe, expect, test } from 'vitest'
import { formatSatang } from '../../domain/money.ts'
import { sampleBudget } from '../../sample/budget.ts'
import { cardLabel, groupDigits, monthLabel, parseAmountInput, repeatLabel, statusLabel, startingMonth } from './format.ts'

describe('parseAmountInput', () => {
  test.each([
    ['1500', 150_000],
    ['1,500.50', 150_050],
    [' 20 ', 2_000],
    ['.5', 50],
    ['5.', 500],
    ['0', 0],
    ['9999999999.99', 999_999_999_999],
  ])('reads "%s"', (text, satang) => {
    expect(parseAmountInput(text)).toEqual({ ok: true, satang })
  })

  test.each([
    ['', 'กรอกจำนวนเงิน'],
    ['abc', 'กรอกเป็นตัวเลข เช่น 1500 หรือ 1500.50'],
    ['.', 'กรอกเป็นตัวเลข เช่น 1500 หรือ 1500.50'],
    ['-5', 'จำนวนเงินต้องไม่ติดลบ'],
    ['1.234', 'ทศนิยมได้ไม่เกิน 2 ตำแหน่ง'],
    ['10000000000', 'จำนวนเงินมากเกินไป'],
  ])('rejects "%s"', (text, error) => {
    expect(parseAmountInput(text)).toEqual({ ok: false, error })
  })
})

test.each([0, 5, 150_000, 150_050, 999_999_999_999])('a displayed amount of %i can be edited as it is', (satang) => {
  expect(parseAmountInput(formatSatang(satang))).toEqual({ ok: true, satang })
})

describe('groupDigits', () => {
  /** "|" marks the caret. */
  const group = (marked: string, deletedForward = false) => {
    const { text, caret } = groupDigits(marked.replace('|', ''), marked.indexOf('|'), deletedForward)
    return `${text.slice(0, caret)}|${text.slice(caret)}`
  }

  test.each([
    ['|', '|'],
    ['150|', '150|'],
    ['1500|', '1,500|'],
    ['1,5000|', '15,000|'],
    ['1234567|', '1,234,567|'],
    ['1500.|', '1,500.|'],
    ['1500.5|', '1,500.5|'],
    ['.5|', '.5|'],
    ['0500|', '500|'],
    ['0|', '0|'],
  ])('typing at the end: "%s" becomes "%s"', (typed, shown) => {
    expect(group(typed)).toBe(shown)
  })

  test('the caret stays by the same digit when editing in the middle', () => {
    expect(group('19|,500.00')).toBe('19|,500.00')
    expect(group('1,59|00')).toBe('15,9|00')
    expect(group('1,|00')).toBe('1|00')
  })

  test('deleting only a comma does not trap the caret', () => {
    expect(group('1|234')).toBe('1|,234')
    expect(group('1|234', true)).toBe('1,|234')
  })

  test.each(['12a|', '-1500|', '1.2.3|'])('leaves "%s" as typed, for the error message to explain', (typed) => {
    expect(group(typed)).toBe(typed)
  })
})

test('monthLabel names the month in Thai with the year as used in the Sheet', () => {
  expect(monthLabel('2027-01-01')).toBe('มกราคม 2027')
  expect(monthLabel('2027-12-01')).toBe('ธันวาคม 2027')
})

test('repeatLabel', () => {
  expect(repeatLabel({ kind: 'once' })).toBe('ครั้งเดียว')
  expect(repeatLabel({ kind: 'monthly' })).toBe('ทุกเดือน')
  expect(repeatLabel({ kind: 'installment', no: 2, total: 10 })).toBe('งวดที่ 2 จาก 10')
})

test('statusLabel depends on the entry type', () => {
  expect(statusLabel('income', false)).toBe('ยังไม่ได้รับ')
  expect(statusLabel('income', true)).toBe('ได้รับแล้ว')
  expect(statusLabel('expense', false)).toBe('ยังไม่จ่าย')
  expect(statusLabel('expense', true)).toBe('จ่ายแล้ว')
})

test('cardLabel tells apart cards of the same name by their owner', () => {
  const budget = sampleBudget()
  const [a, b] = budget.cards.map((card) => ({ ...card, name: 'บัตรเดียวกัน' }))
  expect(cardLabel(a, budget.members)).toBe('บัตรเดียวกัน(A)')
  expect(cardLabel(b, budget.members)).toBe('บัตรเดียวกัน(B)')
})

describe('startingMonth', () => {
  const months = ['2027-01-01', '2027-02-01', '2027-03-01']

  test('opens the current month, or the closest one there is', () => {
    expect(startingMonth(months, new Date(2027, 1, 28))).toBe('2027-02-01')
    expect(startingMonth(months, new Date(2026, 11, 26))).toBe('2027-01-01')
    expect(startingMonth(months, new Date(2027, 9, 1))).toBe('2027-03-01')
  })
})

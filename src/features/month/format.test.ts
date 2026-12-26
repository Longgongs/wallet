import { describe, expect, test } from 'vitest'
import { sampleBudget } from '../../sample/budget.ts'
import { amountInputText, amountText, cardLabel, monthLabel, parseAmountInput, repeatLabel, statusLabel, startingMonth } from './format.ts'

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

test('amountInputText is plain text that parses back to the same amount', () => {
  expect(amountInputText(150_050)).toBe('1500.50')
  expect(amountInputText(150_000)).toBe('1500')
  expect(amountInputText(0)).toBe('0')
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

test('amountText shows satang only when there are any', () => {
  expect(amountText(6_200_000)).toBe('62,000')
  expect(amountText(6_200_050)).toBe('62,000.50')
  expect(amountText(0)).toBe('0')
  expect(amountText(-150_000)).toBe('-1,500')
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

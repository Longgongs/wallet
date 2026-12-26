import { describe, expect, test } from 'vitest'
import { formatSatang, toSatang } from './money.ts'

describe('toSatang', () => {
  test.each([
    [1.15, 115],
    [0.29, 29],
    ['1.15', 115],
    ['12000.00', 1_200_000],
    ['0.5', 50],
    [-12.34, -1234],
    ['9999999999.99', 999_999_999_999],
  ])('converts %s baht to exactly %i satang', (baht, satang) => {
    expect(toSatang(baht)).toBe(satang)
  })

  test('0.10 + 0.20 is exactly 0.30 once converted', () => {
    expect(toSatang(0.1) + toSatang(0.2)).toBe(toSatang(0.3))
  })

  test('never returns negative zero', () => {
    expect(toSatang('-0.00')).toBe(0)
  })

  test.each(['', 'abc', '1.234', '1,000', NaN, Infinity])('rejects %s', (value) => {
    expect(() => toSatang(value)).toThrow(/invalid amount/i)
  })
})

describe('formatSatang', () => {
  test.each([
    [1_860_000, '18,600.00'],
    [5, '0.05'],
    [-123_450, '-1,234.50'],
    [0, '0.00'],
    [-0, '0.00'],
  ])('formats %i as %s', (satang, text) => {
    expect(formatSatang(satang)).toBe(text)
  })
})

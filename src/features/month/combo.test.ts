import { describe, expect, test } from 'vitest'
import { matchOptions, readTyped } from './combo.ts'

const options = [
  { value: '1', label: 'Visa(A)' },
  { value: '2', label: 'Visa(B)' },
  { value: '3', label: 'สะสม A' },
  { value: '4', label: 'สะสม' },
]
const found = (query: string) => matchOptions(options, query).map((o) => o.value)

describe('matchOptions', () => {
  test('offers everything until something is typed', () => {
    expect(found('')).toEqual(['1', '2', '3', '4'])
    expect(found('  ')).toEqual(['1', '2', '3', '4'])
  })

  test('ignores case and the order of words', () => {
    expect(found('visa')).toEqual(['1', '2'])
    expect(found('a สะสม')).toEqual(['3'])
    expect(found('ไม่มี')).toEqual([])
  })
})

describe('readTyped', () => {
  test('takes the only match, and an exact name before longer ones', () => {
    expect(readTyped(options, 'visa(b')).toBe('2')
    expect(readTyped(options, 'สะสม')).toBe('4')
  })

  test('keeps the earlier choice when the text is unclear', () => {
    expect(readTyped(options, 'visa')).toBeUndefined()
    expect(readTyped(options, 'ไม่มี')).toBeUndefined()
  })

  test('emptying the field takes the choice away', () => {
    expect(readTyped(options, ' ')).toBe('')
  })
})

import { expect, test } from 'vitest'
import { screenFromHash } from './screen.ts'

test.each([
  ['#/overview', 'overview'],
  ['#/entries', 'entries'],
  ['#/cards', 'cards'],
  ['#/savings', 'savings'],
  ['', 'overview'],
  ['#/unknown', 'overview'],
])('the address "%s" opens %s', (hash, screen) => {
  expect(screenFromHash(hash)).toBe(screen)
})

test('settings has its own address', () => {
  expect(screenFromHash('#/settings')).toBe('settings')
})

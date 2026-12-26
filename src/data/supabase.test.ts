import { expect, test } from 'vitest'
import { connect, isTemporary, signInErrorText } from './supabase.ts'

test('connect needs both the address and the key', () => {
  expect(connect(undefined, 'key')).toBeNull()
  expect(connect('http://localhost', '')).toBeNull()
})

test('signInErrorText tells a wrong password from a failed connection', () => {
  expect(signInErrorText({ code: 'invalid_credentials', status: 400 })).toBe('อีเมลหรือรหัสผ่านไม่ถูกต้อง')
  expect(signInErrorText({ code: 'over_request_rate_limit', status: 429 })).toMatch('รอสักครู่')
  expect(signInErrorText({ code: undefined, status: 0 })).toMatch('เชื่อมต่อฐานข้อมูลไม่ได้')
  expect(signInErrorText({ code: 'other', status: 422 })).toMatch('other')
})

test('isTemporary: worth sending again, unlike a change the database refuses', () => {
  for (const status of [0, 401, 429, 502, 503, 504]) expect(isTemporary(status)).toBe(true)
  // 500 is how the API reports an error raised by save_changes, such as a deleted row.
  for (const status of [400, 403, 404, 409, 500]) expect(isTemporary(status)).toBe(false)
})

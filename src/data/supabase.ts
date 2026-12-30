// The only file that talks to Supabase.
import { createClient } from '@supabase/supabase-js'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Changes, Tables } from './rows.ts'
import { toBudget } from './rows.ts'
import { SaveError } from './sync.ts'
import type { Backend } from './sync.ts'

/** Null when the address and key are not set. Only ever use the publishable key here. */
export function connect(url: string | undefined, publishableKey: string | undefined): SupabaseClient | null {
  // PKCE brings the answer back in the query, away from the hash that says which screen is open.
  return url && publishableKey ? createClient(url, publishableKey, { auth: { flowType: 'pkce' } }) : null
}

export const isLocalDatabase = (url: string): boolean => ['localhost', '127.0.0.1'].includes(new URL(url).hostname)

/** Calls back with the user's id now and whenever it changes. Null when signed out. Returns how to stop. */
export function watchUser(client: SupabaseClient, onUser: (userId: string | null) => void): () => void {
  const { data } = client.auth.onAuthStateChange((_event, session) => onUser(session?.user.id ?? null))
  return () => data.subscription.unsubscribe()
}

export function signInErrorText({ code, status }: { code?: string; status?: number }): string {
  if (code === 'invalid_credentials') return 'อีเมลหรือรหัสผ่านไม่ถูกต้อง'
  if (status === 429) return 'ลองหลายครั้งเกินไป รอสักครู่แล้วลองใหม่'
  if (!status || status >= 500) {
    return 'เชื่อมต่อฐานข้อมูลไม่ได้ ตรวจอินเทอร์เน็ต หรือโปรเจกต์ Supabase อาจถูกพัก ให้เปิดคืนจาก Supabase dashboard'
  }
  return `เข้าสู่ระบบไม่สำเร็จ (${code ?? status})`
}

export function googleErrorText({ code, error }: { code?: string; error?: string }): string {
  if (code === 'signup_disabled') return 'บัญชี Google นี้ยังไม่มีสิทธิ์ใช้งาน ลองเลือกบัญชีอื่น'
  if (error === 'access_denied') return 'ยกเลิกการเข้าสู่ระบบด้วย Google แล้ว'
  return `เข้าสู่ระบบด้วย Google ไม่สำเร็จ ลองใหม่อีกครั้ง (${code ?? error ?? 'ไม่ทราบสาเหตุ'})`
}

/** Leaves the page for Google, which sends the user back here. Returns why it failed, or null. */
export async function signInWithGoogle(client: SupabaseClient, returnTo: string): Promise<string | null> {
  const { error } = await client.auth.signInWithOAuth({
    provider: 'google',
    // Without the prompt, Google would silently reuse the last account, even a wrong one.
    options: { redirectTo: returnTo, queryParams: { prompt: 'select_account' } },
  })
  return error && googleErrorText({ code: error.code })
}

/** Why coming back from Google did not sign the user in, or null when it did or nobody came back. */
export async function googleReturnError(client: SupabaseClient): Promise<string | null> {
  const { error } = await client.auth.initialize()
  if (!error) return null
  const details = 'details' in error ? (error.details as { code?: string; error?: string } | null) : null
  return googleErrorText(details ?? { code: error.code })
}

/** For the made-up users of the local database. Returns why it failed, or null when it worked. */
export async function signIn(client: SupabaseClient, email: string, password: string): Promise<string | null> {
  const { error } = await client.auth.signInWithPassword({ email, password })
  return error && signInErrorText(error)
}

/** On this device only: the default would sign the user out everywhere. */
export const signOut = (client: SupabaseClient) => client.auth.signOut({ scope: 'local' })

/** The API returns at most this many rows at a time (max_rows). */
const PAGE = 1000

/** The columns that put the rows in the same order every time. */
const ORDER: Record<keyof Tables, string[]> = {
  months: ['month'],
  members: ['sort_order', 'id'],
  savings_accounts: ['sort_order', 'id'],
  cards: ['sort_order', 'id'],
  entries: ['sort_order', 'id'],
  card_transactions: ['sort_order', 'id'],
  card_payments: ['month_id', 'card_id'],
  entry_series: ['sort_order', 'id'],
  card_series: ['sort_order', 'id'],
}

async function readTable<Name extends keyof Tables>(client: SupabaseClient, name: Name): Promise<Tables[Name]> {
  const rows: unknown[] = []
  for (;;) {
    let query = client.from(name).select('*')
    for (const column of ORDER[name]) query = query.order(column)
    const { data, error } = await query.range(rows.length, rows.length + PAGE - 1)
    if (error) throw new Error(error.message)
    rows.push(...data)
    if (data.length < PAGE) return rows as Tables[Name]
  }
}

/** No answer at all (0), a session to renew, or a server that is busy or down. */
export const isTemporary = (status: number): boolean => [0, 401, 429, 502, 503, 504].includes(status)

const REFUSED: Record<string, string> = {
  '23505': 'บันทึกไม่ได้ เพราะมีชื่อนี้หรือรายการนี้อยู่แล้ว',
  P0002: 'บันทึกไม่ได้ เพราะรายการนี้ถูกลบจากอีกเครื่องแล้ว',
  '42501': 'บันทึกไม่ได้ เพราะบัญชีนี้ไม่มีสิทธิ์',
}

function saveError({ code }: { code: string }, status: number): SaveError {
  const text = status === 0 ? 'บันทึกไม่ได้ เพราะเชื่อมต่อฐานข้อมูลไม่ได้' : `บันทึกไม่สำเร็จ (${code || status})`
  return new SaveError(REFUSED[code] ?? text, isTemporary(status))
}

export function createBackend(client: SupabaseClient, userId: string): Backend {
  return {
    async load() {
      const read = <Name extends keyof Tables>(name: Name) => readTable(client, name)
      const [months, members, savings_accounts, cards, entries, card_transactions, card_payments, entry_series, card_series] =
        await Promise.all([
          read('months'),
          read('members'),
          read('savings_accounts'),
          read('cards'),
          read('entries'),
          read('card_transactions'),
          read('card_payments'),
          read('entry_series'),
          read('card_series'),
        ])
      const tables: Tables = {
        months, members, savings_accounts, cards, entries, card_transactions, card_payments, entry_series, card_series,
      }
      return {
        budget: toBudget(tables),
        monthIds: new Map(months.map((m) => [m.month, m.id])),
        memberId: members.find((m) => m.user_id === userId)?.id ?? null,
      }
    },

    async save(changes: Changes) {
      const { error, status } = await client.rpc('save_changes', { changes })
      if (error) throw saveError(error, status)
    },

    async createMonth(month) {
      const { error, status } = await client.rpc('create_next_month', { expected: month })
      if (error) throw saveError(error, status)
    },

    async addEmptyMonth(month) {
      // Both people may add the same month at once.
      const { error, status } = await client
        .from('months')
        .upsert({ month }, { onConflict: 'month', ignoreDuplicates: true })
      if (error) throw saveError(error, status)
    },
  }
}

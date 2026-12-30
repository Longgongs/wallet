import { useEffect, useState, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import {
  connect,
  createBackend,
  googleReturnError,
  isLocalDatabase,
  signIn,
  signInWithGoogle,
  signOut,
  watchUser,
} from './data/supabase.ts'
import { createSync } from './data/sync.ts'
import { LoginPage } from './features/login/LoginPage.tsx'
import { startingMonth } from './features/month/format.ts'
import { MonthPage } from './features/month/MonthPage.tsx'

const client = connect(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY)

type Client = NonNullable<typeof client>

const allowsPassword = import.meta.env.DEV && client !== null && isLocalDatabase(import.meta.env.VITE_SUPABASE_URL)

/** Must be listed under Redirect URLs in Supabase, or the user ends up at the Site URL. */
const homeUrl = () => new URL(import.meta.env.BASE_URL, window.location.origin).href

export default function App() {
  if (client) return <SignedInApp client={client} />
  return (
    <Message title="ยังไม่ได้ตั้งค่าฐานข้อมูล">
      <p>ตั้งค่า VITE_SUPABASE_URL และ VITE_SUPABASE_ANON_KEY ตามตัวอย่างในไฟล์ .env.example แล้วเปิดหน้าเว็บใหม่</p>
    </Message>
  )
}

function SignedInApp({ client }: { client: Client }) {
  // Undefined until the stored session has been read.
  const [userId, setUserId] = useState<string | null>()
  const [returnError, setReturnError] = useState<string | null>(null)
  useEffect(() => watchUser(client, setUserId), [client])
  useEffect(() => {
    void googleReturnError(client).then((error) => {
      if (!error) return
      setReturnError(error)
      // Or a reload would report it again.
      window.history.replaceState(null, '', homeUrl())
    })
  }, [client])

  if (userId === undefined) return <Loading />
  if (userId === null) {
    return (
      <LoginPage
        returnError={returnError}
        onGoogle={() => signInWithGoogle(client, homeUrl())}
        onPassword={allowsPassword ? (email, password) => signIn(client, email, password) : undefined}
      />
    )
  }
  return <BudgetApp key={userId} client={client} userId={userId} />
}

function BudgetApp({ client, userId }: { client: Client; userId: string }) {
  const [sync] = useState(() => createSync(createBackend(client, userId)))
  const { data, loadFailed, saving, error } = useSyncExternalStore(sync.subscribe, sync.getState)
  const [today] = useState(() => new Date())
  const [chosenMonth, setMonth] = useState<string | null>(null)

  // Fetch what the other person changed each time this page is looked at again.
  useEffect(() => {
    const catchUp = () => {
      if (document.visibilityState !== 'visible') return
      sync.retry()
      void sync.refresh()
    }
    catchUp()
    document.addEventListener('visibilitychange', catchUp)
    window.addEventListener('online', catchUp)
    return () => {
      document.removeEventListener('visibilitychange', catchUp)
      window.removeEventListener('online', catchUp)
    }
  }, [sync])

  const isUnsaved = saving !== 'idle'
  useEffect(() => {
    if (!isUnsaved) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [isUnsaved])

  const leave = () => {
    if (isUnsaved && !window.confirm('ยังมีรายการที่บันทึกไม่เสร็จ ถ้าออกตอนนี้รายการนั้นจะหาย ออกเลยไหม?')) return
    void signOut(client)
  }
  const signOutButton = (
    <button type="button" className="button" onClick={leave}>
      ออกจากระบบ
    </button>
  )

  if (!data) {
    if (!loadFailed) return <Loading />
    return (
      <Message title="เชื่อมต่อฐานข้อมูลไม่ได้">
        <p>
          ตรวจอินเทอร์เน็ตแล้วลองใหม่ ถ้ายังไม่ได้ โปรเจกต์ Supabase อาจถูกพักเพราะไม่มีการใช้งาน
          ให้เปิดคืนจาก Supabase dashboard
        </p>
        <button type="button" className="button primary" onClick={() => void sync.refresh()}>
          ลองใหม่
        </button>
        {signOutButton}
      </Message>
    )
  }
  if (data.memberId === null) {
    return (
      <Message title="บัญชีนี้ยังไม่มีสิทธิ์ใช้งาน">
        <p>ต้องใส่ผู้ใช้นี้ในตาราง members จาก Supabase dashboard ก่อน</p>
        {signOutButton}
      </Message>
    )
  }
  const { budget, memberId } = data
  if (budget.months.length === 0) {
    return (
      <Message title="ยังไม่มีเดือนในระบบ">
        <p>ต้องมีเดือนแรกในฐานข้อมูลก่อนจึงจะเริ่มกรอกรายการได้</p>
        {signOutButton}
      </Message>
    )
  }

  const month =
    chosenMonth && budget.months.includes(chosenMonth) ? chosenMonth : startingMonth(budget.months, today)
  return (
    <MonthPage
      budget={budget}
      month={month}
      signedInMemberId={memberId}
      isWaiting={saving === 'waiting'}
      saveError={error}
      onMonthChange={setMonth}
      onChange={sync.change}
      onRetry={sync.retry}
      onRefresh={() => void sync.refresh()}
      onCreateMonth={sync.createMonth}
      onAddPastMonth={sync.addPastMonth}
      onDismissError={sync.dismissError}
      onSignOut={leave}
    />
  )
}

const Loading = () => (
  <main className="message">
    <p role="status">กำลังโหลด…</p>
  </main>
)

function Message({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="message">
      <h1>{title}</h1>
      {children}
    </main>
  )
}

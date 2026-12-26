import { useId, useState } from 'react'

interface Props {
  /** Returns why it failed, or null when it worked. */
  onSignIn: (email: string, password: string) => Promise<string | null>
}

export function LoginPage({ onSignIn }: Props) {
  const id = useId()
  const [error, setError] = useState<string | null>(null)
  const [isBusy, setIsBusy] = useState(false)

  async function submit(data: FormData) {
    const email = String(data.get('email')).trim()
    const password = String(data.get('password'))
    if (!email || !password) return setError('กรอกอีเมลและรหัสผ่าน')

    setIsBusy(true)
    setError(await onSignIn(email, password))
    setIsBusy(false)
  }

  return (
    <main className="message">
      <h1>งบประมาณรายเดือน</h1>
      {/* Not a form action, which would clear the email after a wrong password. */}
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          void submit(new FormData(event.currentTarget))
        }}
      >
        <div className="field">
          <label htmlFor={`${id}-email`}>อีเมล</label>
          <input id={`${id}-email`} name="email" type="email" autoComplete="username" />
        </div>
        <div className="field">
          <label htmlFor={`${id}-password`}>รหัสผ่าน</label>
          <input id={`${id}-password`} name="password" type="password" autoComplete="current-password" />
        </div>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <button type="submit" className="button primary" disabled={isBusy}>
          {isBusy ? 'กำลังเข้าสู่ระบบ…' : 'เข้าสู่ระบบ'}
        </button>
      </form>
    </main>
  )
}

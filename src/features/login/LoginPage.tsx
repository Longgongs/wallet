import { useId, useState } from 'react'

interface Props {
  /** Why the last visit to Google did not sign the user in. */
  returnError: string | null
  /** Leaves for Google. Returns why that failed, or null. */
  onGoogle: () => Promise<string | null>
  /** Only with the local database, whose made-up users have no Google account. */
  onPassword?: (email: string, password: string) => Promise<string | null>
}

export function LoginPage({ returnError, onGoogle, onPassword }: Props) {
  const [ownError, setError] = useState<string | null>()
  const [isBusy, setIsBusy] = useState(false)
  const error = ownError === undefined ? returnError : ownError

  async function run(signIn: () => Promise<string | null>) {
    setError(null)
    setIsBusy(true)
    setError(await signIn())
    setIsBusy(false)
  }

  return (
    <main className="message">
      <h1>Family wallet</h1>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <button type="button" className="button primary" disabled={isBusy} onClick={() => void run(onGoogle)}>
        {isBusy ? 'กำลังเข้าสู่ระบบ…' : 'เข้าสู่ระบบด้วย Google'}
      </button>
      {onPassword && <PasswordForm isBusy={isBusy} onSubmit={(...user) => void run(() => onPassword(...user))} />}
    </main>
  )
}

interface PasswordFormProps {
  isBusy: boolean
  onSubmit: (email: string, password: string) => void
}

function PasswordForm({ isBusy, onSubmit }: PasswordFormProps) {
  const id = useId()
  return (
    // Not a form action, which would clear the email after a wrong password.
    <form
      onSubmit={(event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        onSubmit(String(data.get('email')).trim(), String(data.get('password')))
      }}
    >
      <p className="hint">ฐานข้อมูลในเครื่อง: ใช้ผู้ใช้สมมติจาก seed.sql</p>
      <div className="field">
        <label htmlFor={`${id}-email`}>อีเมล</label>
        <input id={`${id}-email`} name="email" type="email" autoComplete="username" required />
      </div>
      <div className="field">
        <label htmlFor={`${id}-password`}>รหัสผ่าน</label>
        <input id={`${id}-password`} name="password" type="password" autoComplete="current-password" required />
      </div>
      <button type="submit" className="button" disabled={isBusy}>
        เข้าสู่ระบบด้วยรหัสผ่าน
      </button>
    </form>
  )
}

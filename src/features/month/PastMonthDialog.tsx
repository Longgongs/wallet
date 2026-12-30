// Adds an empty month before the latest one, to be filled in by hand.
import { useId, useRef, useState } from 'react'
import { pastMonthProblem } from '../../domain/pastMonth.ts'
import { addMonths } from '../../domain/recurring.ts'
import type { MonthKey } from '../../domain/types.ts'
import { Dialog } from './Dialog.tsx'
import { monthLabel } from './format.ts'
import { MonthField } from './pickers.tsx'

const YEARS_BACK = 10

interface Props {
  /** Every month that exists, in order. */
  months: MonthKey[]
  /** Returns why it failed, or null when the month exists now. */
  onAdd: (month: MonthKey) => Promise<string | null>
  /** Called once the month exists. */
  onOpenMonth: (month: MonthKey) => void
  onClosed: () => void
}

export function PastMonthDialog({ months, onAdd, onOpenMonth, onClosed }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const id = useId()
  const latest = months[months.length - 1]
  const [month, setMonth] = useState(() => addMonths(months[0], -1))
  const [error, setError] = useState<string | null>(null)
  const [isBusy, setIsBusy] = useState(false)

  function choose(next: MonthKey) {
    setMonth(next)
    setError(null)
  }

  async function add() {
    const problem = pastMonthProblem(months, month)
    if (problem === 'exists') return setError(`มีเดือน${monthLabel(month)} ในระบบแล้ว`)
    if (problem === 'notPast') return setError(`เลือกเดือนก่อน${monthLabel(latest)}`)

    setIsBusy(true)
    const failure = await onAdd(month)
    setIsBusy(false)
    setError(failure)
    if (failure) return
    onOpenMonth(month)
    dialog.current?.close()
  }

  return (
    <Dialog ref={dialog} titleId={`${id}-title`} onClosed={onClosed}>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          void add()
        }}
      >
        <h2 id={`${id}-title`}>เพิ่มเดือนย้อนหลัง</h2>
        <MonthField
          label="เดือน"
          value={month}
          onChange={choose}
          firstYear={Number(months[0].slice(0, 4)) - YEARS_BACK}
          lastYear={Number(latest.slice(0, 4))}
          isAllowed={(m) => pastMonthProblem(months, m) === null}
        />
        <p className="hint">เดือนใหม่จะว่าง ไม่มีรายการประจำมาให้ ให้เพิ่มรายการเอง</p>
        <p className="hint">
          ยอดเริ่มต้นของบัญชีเก็บเงินและบัตรคือยอดก่อนเดือนแรกสุดในระบบ ถ้ารายการย้อนหลังใช้บัญชีเก็บเงินหรือบัตร
          ยอดยกมาของเดือนหลังจะเปลี่ยนตาม ให้ปรับยอดเริ่มต้นในหน้าตั้งค่า
        </p>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <div className="form-actions">
          <button type="button" className="button" onClick={() => dialog.current?.close()}>
            ยกเลิก
          </button>
          <button type="submit" className="button primary" disabled={isBusy}>
            {isBusy ? 'กำลังเพิ่ม…' : 'เพิ่มเดือน'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}

// Shows what the next month will hold before it is created.
import { useId, useRef, useState } from 'react'
import { formatSatang } from '../../domain/money.ts'
import { planNextMonth } from '../../domain/nextMonth.ts'
import type { EndReason } from '../../domain/nextMonth.ts'
import type { Budget, MonthKey, Repeat, Satang } from '../../domain/types.ts'
import { Dialog } from './Dialog.tsx'
import { cardLabel, monthLabel, repeatLabel, typeLabel } from './format.ts'

const REASONS: Record<EndReason, string> = {
  once: 'ครั้งเดียว',
  paidOff: 'ผ่อนครบแล้ว',
  retiredCard: 'บัตรเลิกใช้แล้ว',
  cancelled: 'ยกเลิกแล้ว',
}

interface Props {
  budget: Budget
  /** The month to create, fixed when the dialog opened. */
  month: MonthKey
  /** Returns why it failed, or null when the month exists now. */
  onCreate: (month: MonthKey) => Promise<string | null>
  /** Called once the month exists. */
  onOpenMonth: (month: MonthKey) => void
  onClosed: () => void
}

interface Row {
  key: string
  name: string
  amount: Satang
  details: string
  warning?: string
}

export function NextMonthDialog({ budget, month, onCreate, onOpenMonth, onClosed }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const [error, setError] = useState<string | null>(null)
  const [isBusy, setIsBusy] = useState(false)
  // The other person may create it while this is open.
  const exists = budget.months.includes(month)
  const label = monthLabel(month)

  function open() {
    onOpenMonth(month)
    dialog.current?.close()
  }

  async function create() {
    setIsBusy(true)
    const problem = await onCreate(month)
    setIsBusy(false)
    setError(problem)
    if (!problem) open()
  }

  return (
    <Dialog ref={dialog} titleId={titleId} className="review" onClosed={onClosed}>
      <h2 id={titleId}>สร้างเดือน{label}</h2>
      {exists ? <p>มีเดือนนี้ในระบบแล้ว</p> : <Plan budget={budget} />}
      <div className="review-actions">
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <div className="form-actions">
          <button type="button" className="button" onClick={() => dialog.current?.close()}>
            ยกเลิก
          </button>
          {exists ? (
            <button type="button" className="button primary" onClick={open}>
              ไปที่เดือน{label}
            </button>
          ) : (
            <button type="button" className="button primary" disabled={isBusy} onClick={() => void create()}>
              {isBusy ? 'กำลังสร้าง…' : 'ยืนยันสร้างเดือน'}
            </button>
          )}
        </div>
      </div>
    </Dialog>
  )
}

function Plan({ budget }: { budget: Budget }) {
  const plan = planNextMonth(budget)
  const memberName = (id: string) => budget.members.find((m) => m.id === id)?.name ?? ''
  const cardName = (id: string) => {
    const card = budget.cards.find((c) => c.id === id)
    return card ? cardLabel(card, budget.members) : ''
  }
  const details = (owner: string, last: Repeat | EndReason) =>
    `${owner} · ${typeof last === 'string' ? REASONS[last] : repeatLabel(last)}`

  const ending: Row[] = [
    ...plan.endingEntries.map(({ item, reason }) => ({
      key: item.id,
      name: item.description,
      amount: item.amount,
      details: details(`${memberName(item.memberId)} · ${typeLabel(item.type)}`, reason),
    })),
    ...plan.endingCardItems.map(({ item, reason }) => ({
      key: item.id,
      name: item.description,
      amount: item.amount,
      details: details(cardName(item.cardId), reason),
    })),
  ]
  const entries: Row[] = plan.entries.map((e) => ({
    key: e.seriesId,
    name: e.description,
    amount: e.amount,
    details: details(`${memberName(e.memberId)} · ${typeLabel(e.type)}`, e.repeat),
    warning: e.retiredAccount ? `บัญชี ${e.retiredAccount} เลิกใช้แล้ว` : undefined,
  }))
  const cardItems: Row[] = plan.cardItems.map((t) => ({
    key: t.seriesId,
    name: t.description,
    amount: t.amount,
    details: details(cardName(t.cardId), t.repeat),
  }))
  const warned = entries.filter((e) => e.warning).length

  return (
    <>
      <p className="hint">
        ทุกรายการเริ่มที่ยังไม่จ่าย / ยังไม่ได้รับ และแก้ยอดทีหลังได้ ยอดค้างบัตรและเงินเก็บยกมาเอง
      </p>
      {warned > 0 && (
        <p className="warning">
          มี {warned} รายการที่ใช้บัญชีเก็บเงินที่เลิกใช้แล้ว รายการจะยังมาตามเดิม ให้เปลี่ยนบัญชีหรือลบออกหลังสร้างเดือน
        </p>
      )}
      <RowList title="จะหายไป" rows={ending} empty="ไม่มีรายการที่หายไป" />
      <RowList title="จะมา: รายได้และรายจ่าย" rows={entries} empty="ไม่มีรายการประจำ" />
      <RowList title="จะมา: รายการใช้บัตร" rows={cardItems} empty="ไม่มีรายการประจำ" />
    </>
  )
}

function RowList({ title, rows, empty }: { title: string; rows: Row[]; empty: string }) {
  const id = useId()
  return (
    <div>
      <h3 id={id}>
        {title} <span>{rows.length} รายการ</span>
      </h3>
      {rows.length === 0 ? (
        <p className="hint">{empty}</p>
      ) : (
        <ul className="review-list" aria-labelledby={id}>
          {rows.map((row) => (
            <li key={row.key}>
              <span>{row.name}</span>
              <span className="number">{formatSatang(row.amount)}</span>
              <span className="details">{row.details}</span>
              {row.warning && <span className="details error">{row.warning}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

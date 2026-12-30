// Each member's income, expenses and card bills as a checklist, unpaid first.
import { useId } from 'react'
import type { ReactNode } from 'react'
import { memberCardBills, summarizeMonth, toggledPayment } from '../../domain/budget.ts'
import type { CardBill } from '../../domain/budget.ts'
import { formatSatang } from '../../domain/money.ts'
import type { Budget, Entry, MonthKey } from '../../domain/types.ts'
import { checklist } from './checklist.ts'
import type { ChecklistRow } from './checklist.ts'
import { repeatLabel, statusLabel } from './format.ts'
import { Icon } from './Icon.tsx'
import { screenHref } from './screen.ts'

interface Props {
  budget: Budget
  month: MonthKey
  /** The member shown on a narrow screen. A wide one shows everybody. */
  memberId: string
  onMemberChange: (memberId: string) => void
  onEdit: (entry: Entry) => void
  onToggle: (entry: Entry) => void
  onToggleCard: (bill: CardBill) => void
}

// oxlint-disable-next-line react/only-export-components
export const statusButtonId = (itemId: string) => `status-${itemId}`

export function EntriesScreen(props: Props) {
  const { budget, month, memberId, onMemberChange, onEdit, onToggle, onToggleCard } = props
  const { byMember } = summarizeMonth(budget, month)
  const radioName = useId()

  function renderRow(row: ChecklistRow) {
    if (row.kind === 'card') return <CardRow key={row.bill.card.id} bill={row.bill} onToggle={onToggleCard} />
    return <EntryRow key={row.entry.id} budget={budget} entry={row.entry} onEdit={onEdit} onToggle={onToggle} />
  }

  return (
    <>
      <fieldset className="member-switch">
        <legend className="visually-hidden">ดูรายการของ</legend>
        <div className="choices">
          {budget.members.map((m) => (
            <label key={m.id}>
              <input type="radio" name={radioName} checked={m.id === memberId} onChange={() => onMemberChange(m.id)} />
              <span>
                {m.name}
                <small>คงเหลือ {formatSatang(byMember[m.id].remaining)}</small>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="members">
        {budget.members.map((m) => {
          const entries = budget.entries.filter((e) => e.month === month && e.memberId === m.id)
          const { toReceive, toPay, done } = checklist(entries, memberCardBills(budget, m.id, month))
          const isEmpty = toReceive.length + toPay.length + done.length === 0

          return (
            <section key={m.id} className={m.id === memberId ? undefined : 'wide-only'} aria-label={`รายการของ ${m.name}`}>
              <div className="member-heading">
                <h2>{m.name}</h2>
                <p>คงเหลือ {formatSatang(byMember[m.id].remaining)}</p>
              </div>
              {isEmpty && <p className="empty">เดือนนี้ยังไม่มีรายการของ {m.name} กดปุ่ม "เพิ่มรายได้หรือรายจ่าย" เพื่อเริ่ม</p>}
              <Group title="ยังไม่ได้รับ" className="to-receive" rows={toReceive} renderRow={renderRow} />
              <Group title="ยังไม่จ่าย" className="to-pay" rows={toPay} renderRow={renderRow} />
              <Group title="เรียบร้อยแล้ว" rows={done} renderRow={renderRow} />
            </section>
          )
        })}
      </div>
    </>
  )
}

interface GroupProps {
  title: string
  className?: string
  rows: ChecklistRow[]
  renderRow: (row: ChecklistRow) => ReactNode
}

function Group({ title, className = '', rows, renderRow }: GroupProps) {
  if (rows.length === 0) return null
  return (
    <div className={`group ${className}`}>
      <h3>
        {title} <span>{rows.length} รายการ</span>
      </h3>
      <ul className="checklist">{rows.map(renderRow)}</ul>
    </div>
  )
}

interface EntryRowProps {
  budget: Budget
  entry: Entry
  onEdit: (entry: Entry) => void
  onToggle: (entry: Entry) => void
}

function EntryRow({ budget, entry, onEdit, onToggle }: EntryRowProps) {
  const accountName = (id: string | null) => budget.accounts.find((a) => a.id === id)?.name
  const status = statusLabel(entry.type, entry.isSettled)
  const details = [
    // The heading of the other groups already says as much.
    entry.isSettled && status,
    entry.fromAccountId && `จ่ายจาก ${accountName(entry.fromAccountId)}`,
    entry.toAccountId && `เก็บเข้า ${accountName(entry.toAccountId)}`,
    entry.repeat.kind === 'installment' && repeatLabel(entry.repeat),
    // A target equal to the amount says nothing new.
    entry.target !== null && entry.target !== entry.amount && `เป้าหมาย ${formatSatang(entry.target)}`,
  ].filter(Boolean)

  return (
    <li className={entry.type === 'income' ? 'income' : undefined}>
      <button
        type="button"
        id={statusButtonId(entry.id)}
        className={entry.isSettled ? 'check done' : 'check'}
        onClick={() => onToggle(entry)}
        aria-label={`${entry.description}: ${status} แตะเพื่อสลับ`}
      >
        <span>{entry.isSettled && <Icon name="check" />}</span>
      </button>
      <button type="button" className="row" onClick={() => onEdit(entry)}>
        <span className="name">{entry.description}</span>
        <span className="amount">{formatSatang(entry.amount)}</span>
        {details.length > 0 && <span className="details">{details.join(' · ')}</span>}
      </button>
    </li>
  )
}

/** The figures follow the cards screen. Ticking the bill fills in the payment there. */
function CardRow({ bill, onToggle }: { bill: CardBill; onToggle: (bill: CardBill) => void }) {
  const { card, isPaid, netSpent, outstanding } = bill
  const status = statusLabel('expense', isPaid)
  const tick = <span>{isPaid && <Icon name="check" />}</span>
  const details = [
    isPaid ? status : 'บัตรเครดิต',
    `ใช้เดือนนี้ ${formatSatang(netSpent)}`,
    !isPaid && card.dueDay !== null && `ครบกำหนดวันที่ ${card.dueDay}`,
  ].filter(Boolean)

  return (
    <li>
      {toggledPayment(bill) === null ? (
        <span className="check done">{tick}</span>
      ) : (
        <button
          type="button"
          id={statusButtonId(card.id)}
          className={isPaid ? 'check done' : 'check'}
          onClick={() => onToggle(bill)}
          aria-label={`${card.name}: ${status} แตะเพื่อสลับและปรับยอดชำระ`}
        >
          {tick}
        </button>
      )}
      <a className="row" href={screenHref('cards')}>
        <span className="name">{card.name}</span>
        <span className="amount">{formatSatang(isPaid ? netSpent : outstanding)}</span>
        <span className="details">{details.join(' · ')}</span>
      </a>
    </li>
  )
}

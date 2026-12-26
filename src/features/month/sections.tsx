// The cards and savings screens.
import { useId, useState } from 'react'
import {
  accountStatement,
  allCardsStatement,
  cardStatement,
} from '../../domain/budget.ts'
import type { Budget, CardPayment, CardTransaction, MonthKey, Satang } from '../../domain/types.ts'
import { amountInputText, amountText, cardLabel, parseAmountInput, repeatLabel } from './format.ts'
import { screenHref } from './screen.ts'

interface SectionProps {
  budget: Budget
  month: MonthKey
}

const nameOf = (items: { id: string; name: string }[], id: string | null) =>
  items.find((item) => item.id === id)?.name ?? ''

const AddInSettings = ({ text }: { text: string }) => (
  <p className="empty">
    {text} เพิ่มได้ที่<a href={screenHref('settings')}>หน้าตั้งค่า</a>
  </p>
)

interface CardsProps extends SectionProps {
  onPay: (payment: CardPayment) => void
}

export function CardsSection({ budget, month, onPay }: CardsProps) {
  const total = allCardsStatement(budget, month)
  const rows = budget.cards
    .map((card) => ({ card, statement: cardStatement(budget, card.id, month) }))
    // A retired card stays visible for as long as it has figures.
    .filter(({ card, statement }) => card.isActive || Object.values(statement).some((v) => v !== 0))

  return (
    <section aria-labelledby="cards-title">
      <h2 id="cards-title">บัตรเครดิต</h2>
      {budget.cards.length === 0 && <AddInSettings text="ยังไม่มีบัตร" />}
      <table className="statement">
        <thead>
          <tr>
            <th scope="col">บัตร</th>
            <th scope="col">เจ้าของ</th>
            <th scope="col" className="number">ยอดค้างยกมา</th>
            <th scope="col" className="number">ยอดใช้</th>
            <th scope="col" className="number">cash back</th>
            <th scope="col" className="number">ชำระแล้ว</th>
            <th scope="col" className="number">ค้างชำระ</th>
            <th scope="col">ครบกำหนด</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ card, statement }) => (
            <tr key={card.id}>
              <th scope="row">{card.name}</th>
              <td data-label="เจ้าของ">{nameOf(budget.members, card.ownerId)}</td>
              <td data-label="ยอดค้างยกมา" className="number">{amountText(statement.opening)}</td>
              <td data-label="ยอดใช้" className="number">{amountText(statement.spent)}</td>
              {/* The inputs remount when the stored value changes, so the text never goes stale. */}
              <td data-label="cash back" className="number">
                <AmountInput
                  key={`${month}-${statement.cashback}`}
                  label={`cash back ${card.name}`}
                  value={statement.cashback}
                  onChange={(cashback) => onPay({ month, cardId: card.id, amount: statement.paid, cashback })}
                />
              </td>
              <td data-label="ชำระแล้ว" className="number">
                <AmountInput
                  key={`${month}-${statement.paid}`}
                  label={`ยอดชำระ ${card.name}`}
                  value={statement.paid}
                  onChange={(amount) => onPay({ month, cardId: card.id, amount, cashback: statement.cashback })}
                />
              </td>
              <td data-label="ค้างชำระ" className="number key-figure">{amountText(statement.outstanding)}</td>
              <td data-label="ครบกำหนด">{card.dueDay === null ? 'ไม่ระบุ' : `วันที่ ${card.dueDay}`}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">รวมทุกบัตร</th>
            <td className="wide-only" />
            <td data-label="ยอดค้างยกมา" className="number">{amountText(total.opening)}</td>
            <td data-label="ยอดใช้" className="number">{amountText(total.spent)}</td>
            <td data-label="cash back" className="number">{amountText(total.cashback)}</td>
            <td data-label="ชำระแล้ว" className="number">{amountText(total.paid)}</td>
            <td data-label="ค้างชำระ" className="number key-figure">{amountText(total.outstanding)}</td>
            <td className="wide-only" />
          </tr>
        </tfoot>
      </table>
    </section>
  )
}

interface AmountInputProps {
  label: string
  value: Satang
  onChange: (amount: Satang) => void
}

/** Saves when it loses focus or on Enter. */
function AmountInput({ label, value, onChange }: AmountInputProps) {
  const errorId = useId()
  const [text, setText] = useState(amountInputText(value))
  const [error, setError] = useState('')

  function commit() {
    const parsed = parseAmountInput(text.trim() === '' ? '0' : text)
    if (!parsed.ok) return setError(parsed.error)
    setError('')
    setText(amountInputText(parsed.satang))
    if (parsed.satang !== value) onChange(parsed.satang)
  }

  return (
    <>
      <input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        className="payment"
        aria-label={label}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onFocus={(e) => e.target.select()}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
      />
      {error && (
        <span id={errorId} role="alert" className="error">
          {error}
        </span>
      )}
    </>
  )
}

export function AccountsSection({ budget, month }: SectionProps) {
  const rows = budget.accounts
    .map((account) => ({ account, statement: accountStatement(budget, account.id, month) }))
    .filter(({ account, statement }) => account.isActive || Object.values(statement).some((v) => v !== 0))

  return (
    <section aria-labelledby="accounts-title">
      <h2 id="accounts-title">บัญชีเก็บเงิน</h2>
      {budget.accounts.length === 0 && <AddInSettings text="ยังไม่มีบัญชีเก็บเงิน" />}
      <table className="statement accounts">
        <thead>
          <tr>
            <th scope="col">บัญชี</th>
            <th scope="col" className="number">ยอดยกมา</th>
            <th scope="col" className="number">เงินเข้า</th>
            <th scope="col" className="number">เงินออก</th>
            <th scope="col" className="number">คงเหลือ</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ account, statement }) => (
            <tr key={account.id}>
              <th scope="row">{account.name}</th>
              <td data-label="ยอดยกมา" className="number">{amountText(statement.opening)}</td>
              <td data-label="เงินเข้า" className="number">{amountText(statement.deposits)}</td>
              <td data-label="เงินออก" className="number">{amountText(statement.withdrawals)}</td>
              <td data-label="คงเหลือ" className="number key-figure">{amountText(statement.closing)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

interface CardTransactionsProps extends SectionProps {
  onEdit: (transaction: CardTransaction) => void
}

export function CardTransactionsSection({ budget, month, onEdit }: CardTransactionsProps) {
  const transactions = budget.cardTransactions.filter((t) => t.month === month)
  const cardName = (id: string) => {
    const card = budget.cards.find((c) => c.id === id)
    return card ? cardLabel(card, budget.members) : ''
  }

  return (
    <section aria-labelledby="card-transactions-title">
      <h2 id="card-transactions-title">รายการใช้บัตร</h2>
      {transactions.length === 0 ? (
        <p className="empty">เดือนนี้ยังไม่มีรายการใช้บัตร กดปุ่ม "เพิ่มรายการใช้บัตร" เพื่อเริ่ม</p>
      ) : (
        <table className="list">
          <thead>
            <tr>
              <th scope="col">รายการ</th>
              <th scope="col">บัตร</th>
              <th scope="col" className="number">จำนวนเงิน</th>
              <th scope="col">รอบ</th>
            </tr>
          </thead>
          <tbody>
            {transactions.map((t) => (
              <tr key={t.id}>
                <td className="main">
                  <button type="button" className="row-link" onClick={() => onEdit(t)}>
                    {t.description}
                  </button>
                  <span className="details narrow-only">
                    {cardName(t.cardId)} · {repeatLabel(t.repeat)}
                  </span>
                </td>
                <td className="wide-only">{cardName(t.cardId)}</td>
                <td className="number amount">{amountText(t.amount)}</td>
                <td className="wide-only">{repeatLabel(t.repeat)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}

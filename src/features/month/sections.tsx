// The cards and savings screens.
import { useId, useState } from 'react'
import {
  accountStatement,
  allCardsStatement,
  cardStatement,
} from '../../domain/budget.ts'
import { formatSatang } from '../../domain/money.ts'
import type { Budget, CardPayment, CardTransaction, MonthKey, Satang } from '../../domain/types.ts'
import { CardFilter } from './CardFilter.tsx'
import { MoneyInput } from './fields.tsx'
import { cardLabel, parseAmountInput, repeatLabel } from './format.ts'
import { screenHref } from './screen.ts'

interface SectionProps {
  budget: Budget
  month: MonthKey
}

const AddInSettings = ({ text }: { text: string }) => (
  <p className="empty">
    {text} เพิ่มได้ที่<a href={screenHref('settings')}>หน้าตั้งค่า</a>
  </p>
)

interface CardsProps extends SectionProps {
  onPay: (payment: CardPayment) => void
}

/** Whether the cards are folded, remembered on this device. */
const FOLDED_KEY = 'wallet.cardsFolded'

function readFolded(): boolean {
  try {
    return localStorage.getItem(FOLDED_KEY) === '1'
  } catch {
    return false
  }
}

function storeFolded(isFolded: boolean) {
  try {
    localStorage.setItem(FOLDED_KEY, isFolded ? '1' : '0')
  } catch {
    // Storage may be blocked. Folding still works until the page is left.
  }
}

export function CardsSection({ budget, month, onPay }: CardsProps) {
  const [isFolded, setIsFolded] = useState(readFolded)
  const total = allCardsStatement(budget, month)
  const rows = budget.cards
    .map((card) => ({ card, statement: cardStatement(budget, card.id, month) }))
    // A retired card stays visible for as long as it has figures.
    .filter(({ card, statement }) => card.isActive || Object.values(statement).some((v) => v !== 0))

  return (
    <section className="statement-section to-pay" aria-labelledby="cards-title">
      <div className="section-heading">
        <h2 id="cards-title">บัตรเครดิต</h2>
        {rows.length > 0 && (
          <button
            type="button"
            className={isFolded ? 'text-button fold folded' : 'text-button fold'}
            aria-expanded={!isFolded}
            aria-controls="cards-table"
            onClick={() => {
              storeFolded(!isFolded)
              setIsFolded(!isFolded)
            }}
          >
            {isFolded ? 'ขยาย' : 'ย่อ'}
          </button>
        )}
      </div>
      {budget.cards.length === 0 && <AddInSettings text="ยังไม่มีบัตร" />}
      <table id="cards-table" className={isFolded ? 'statement folded' : 'statement'}>
        <thead>
          <tr>
            <th scope="col">บัตร</th>
            {!isFolded && <th scope="col">ครบกำหนด</th>}
            <th scope="col" className="number">ยอดค้างยกมา</th>
            <th scope="col" className="number">ยอดใช้</th>
            {!isFolded && (
              <>
                <th scope="col" className="number">cash back</th>
                <th scope="col" className="number">ชำระแล้ว</th>
                <th scope="col" className="number">ค้างชำระ</th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ card, statement }) => (
            <tr key={card.id}>
              <th scope="row">{cardLabel(card, budget.members)}</th>
              {!isFolded && (
                <td className="due">
                  <span className="narrow-only">ครบกำหนด </span>
                  {card.dueDay === null ? 'ไม่ระบุ' : `วันที่ ${card.dueDay}`}
                </td>
              )}
              <td data-label="ยอดค้างยกมา" className="number">{formatSatang(statement.opening)}</td>
              <td data-label="ยอดใช้" className="number">{formatSatang(statement.spent)}</td>
              {!isFolded && (
                <>
                  {/* The inputs remount when the stored value changes, so the text never goes stale. */}
                  <td data-label="cash back" className="number">
                    <AmountInput
                      key={`${month}-${statement.cashback}`}
                      label={`cash back ${cardLabel(card, budget.members)}`}
                      value={statement.cashback}
                      onChange={(cashback) => onPay({ month, cardId: card.id, amount: statement.paid, cashback })}
                    />
                  </td>
                  <td data-label="ชำระแล้ว" className="number">
                    <AmountInput
                      key={`${month}-${statement.paid}`}
                      label={`ยอดชำระ ${cardLabel(card, budget.members)}`}
                      value={statement.paid}
                      onChange={(amount) => onPay({ month, cardId: card.id, amount, cashback: statement.cashback })}
                    />
                  </td>
                  <td data-label="ค้างชำระ" className={statement.outstanding > 0 ? 'number key-figure owed' : 'number key-figure'}>
                    {formatSatang(statement.outstanding)}
                  </td>
                </>
              )}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">รวมทุกบัตร</th>
            {!isFolded && <td className="wide-only" />}
            <td data-label="ยอดค้างยกมา" className="number">{formatSatang(total.opening)}</td>
            <td data-label="ยอดใช้" className="number">{formatSatang(total.spent)}</td>
            {!isFolded && (
              <>
                <td data-label="cash back" className="number">{formatSatang(total.cashback)}</td>
                <td data-label="ชำระแล้ว" className="number">{formatSatang(total.paid)}</td>
                <td data-label="ค้างชำระ" className="number key-figure">{formatSatang(total.outstanding)}</td>
              </>
            )}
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
  const [text, setText] = useState(formatSatang(value))
  const [error, setError] = useState('')

  function commit() {
    const parsed = parseAmountInput(text.trim() === '' ? '0' : text)
    if (!parsed.ok) return setError(parsed.error)
    setError('')
    setText(formatSatang(parsed.satang))
    if (parsed.satang !== value) onChange(parsed.satang)
  }

  return (
    <>
      <MoneyInput
        className="payment"
        aria-label={label}
        value={text}
        onChange={setText}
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
    <section className="statement-section savings" aria-labelledby="accounts-title">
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
              <td data-label="ยอดยกมา" className="number">{formatSatang(statement.opening)}</td>
              <td data-label="เงินเข้า" className="number">{formatSatang(statement.deposits)}</td>
              <td data-label="เงินออก" className="number">{formatSatang(statement.withdrawals)}</td>
              <td data-label="คงเหลือ" className="number key-figure">{formatSatang(statement.closing)}</td>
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
  const [hiddenIds, setHiddenIds] = useState<string[]>([])
  const all = budget.cardTransactions.filter((t) => t.month === month)
  const usedCards = budget.cards.filter((c) => all.some((t) => t.cardId === c.id))
  const transactions = all.filter((t) => !hiddenIds.includes(t.cardId))
  const cardName = (id: string) => {
    const card = budget.cards.find((c) => c.id === id)
    return card ? cardLabel(card, budget.members) : ''
  }

  return (
    <section className="savings" aria-labelledby="card-transactions-title">
      <div className="section-heading">
        <h2 id="card-transactions-title">รายการใช้บัตร</h2>
        {usedCards.length > 1 && (
          <CardFilter
            cards={usedCards.map((c) => ({ id: c.id, label: cardLabel(c, budget.members) }))}
            hidden={hiddenIds}
            onChange={setHiddenIds}
          />
        )}
      </div>
      <p className="hint" role="status">
        {transactions.length < all.length && `แสดง ${transactions.length} จาก ${all.length} รายการ`}
      </p>
      {all.length === 0 ? (
        <p className="empty">เดือนนี้ยังไม่มีรายการใช้บัตร กดปุ่ม "เพิ่มรายการใช้บัตร" เพื่อเริ่ม</p>
      ) : transactions.length > 0 && (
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
                <td className="number amount">{formatSatang(t.amount)}</td>
                <td className="wide-only">{repeatLabel(t.repeat)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}

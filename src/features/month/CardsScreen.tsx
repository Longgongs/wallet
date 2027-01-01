import { useId, useState } from 'react'
import type { ReactNode } from 'react'
import { allCardsStatement } from '../../domain/budget.ts'
import { formatSatang } from '../../domain/money.ts'
import type { Budget, CardPayment, CardTransaction, MonthKey, Satang } from '../../domain/types.ts'
import { cardRows } from './cardRows.ts'
import { cardLabel } from './format.ts'
import { Icon } from './Icon.tsx'
import { AddInSettings, AmountInput, CardsSection, CardTransactionsSection } from './sections.tsx'
import { useIsWide } from './useIsWide.ts'

export type CardsView = 'cards' | 'transactions'

interface Props {
  budget: Budget
  month: MonthKey
  /** Which half is open on a phone. A wide screen shows both. */
  view: CardsView
  onViewChange: (view: CardsView) => void
  onPay: (payment: CardPayment) => void
  onEdit: (transaction: CardTransaction) => void
}

const VIEWS: [CardsView, string][] = [
  ['cards', 'บัตร'],
  ['transactions', 'รายการใช้'],
]

export function CardsScreen({ budget, month, view, onViewChange, onPay, onEdit }: Props) {
  const isWide = useIsWide()
  const name = useId()
  const transactions = <CardTransactionsSection budget={budget} month={month} onEdit={onEdit} />

  if (isWide) {
    return (
      <>
        <CardsSection budget={budget} month={month} onPay={onPay} />
        {transactions}
      </>
    )
  }
  return (
    <>
      <fieldset className="member-switch view-switch">
        <legend className="visually-hidden">เลือกส่วนที่จะดู</legend>
        <div className="choices">
          {VIEWS.map(([value, label]) => (
            <label key={value}>
              <input type="radio" name={name} checked={value === view} onChange={() => onViewChange(value)} />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {view === 'cards' ? <CardList budget={budget} month={month} onPay={onPay} /> : transactions}
    </>
  )
}

/** One line for each card, which opens to show the rest and to fill in payments. */
function CardList({ budget, month, onPay }: Pick<Props, 'budget' | 'month' | 'onPay'>) {
  const total = allCardsStatement(budget, month)
  const rows = cardRows(budget, month)
  if (budget.cards.length === 0) return <AddInSettings text="ยังไม่มีบัตร" />

  return (
    <section className="to-pay" aria-labelledby="card-list-title">
      <div className="card-total">
        <h2 id="card-list-title">ค้างชำระทุกบัตร</h2>
        <p className={total.outstanding > 0 ? 'owed' : undefined}>{formatSatang(total.outstanding)}</p>
      </div>
      <ul className="card-list">
        {rows.map(({ card, statement }) => {
          const label = cardLabel(card, budget.members)
          return (
            <CardLine key={card.id} name={label} opening={statement.opening} spent={statement.spent}>
              <Figure label="ค้างชำระ">
                <strong className={statement.outstanding > 0 ? 'owed' : undefined}>
                  {formatSatang(statement.outstanding)}
                </strong>
              </Figure>
              <Figure label="ครบกำหนด">{card.dueDay === null ? 'ไม่ระบุ' : `วันที่ ${card.dueDay}`}</Figure>
              {/* The inputs remount when the stored value changes, so the text never goes stale. */}
              <Figure label="cash back">
                <AmountInput
                  key={`${month}-${statement.cashback}`}
                  label={`cash back ${label}`}
                  value={statement.cashback}
                  onChange={(cashback) => onPay({ month, cardId: card.id, amount: statement.paid, cashback })}
                />
              </Figure>
              <Figure label="ชำระแล้ว">
                <AmountInput
                  key={`${month}-${statement.paid}`}
                  label={`ยอดชำระ ${label}`}
                  value={statement.paid}
                  onChange={(amount) => onPay({ month, cardId: card.id, amount, cashback: statement.cashback })}
                />
              </Figure>
            </CardLine>
          )
        })}
        <CardLine name="รวมทุกบัตร" opening={total.opening} spent={total.spent}>
          <Figure label="cash back">{formatSatang(total.cashback)}</Figure>
          <Figure label="ชำระแล้ว">{formatSatang(total.paid)}</Figure>
        </CardLine>
      </ul>
    </section>
  )
}

interface CardLineProps {
  name: string
  opening: Satang
  spent: Satang
  children: ReactNode
}

function CardLine({ name, opening, spent, children }: CardLineProps) {
  const id = useId()
  const [isOpen, setIsOpen] = useState(false)
  return (
    <li>
      <button
        type="button"
        className="card-line"
        aria-expanded={isOpen}
        aria-controls={isOpen ? id : undefined}
        onClick={() => setIsOpen(!isOpen)}
      >
        <span className="name">{name}</span>
        <span className="figure">{formatSatang(spent)}</span>
        <Icon name="expand" />
        <span className="details">ยอดค้างยกมา {formatSatang(opening)}</span>
        <span className="details">ยอดใช้</span>
      </button>
      {isOpen && (
        <dl id={id} className="card-details">
          {children}
        </dl>
      )}
    </li>
  )
}

function Figure({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

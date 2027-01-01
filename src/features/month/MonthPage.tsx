import { useEffect, useRef, useState } from 'react'
import { newId } from '../../data/change.ts'
import type { Change } from '../../data/change.ts'
import { toggledPayment } from '../../domain/budget.ts'
import type { CardBill } from '../../domain/budget.ts'
import { addMonths } from '../../domain/recurring.ts'
import type { Budget, CardTransaction, Entry, MonthKey, Satang } from '../../domain/types.ts'
import { AddMenu } from './AddMenu.tsx'
import type { NewItem } from './AddMenu.tsx'
import { CardsScreen } from './CardsScreen.tsx'
import type { CardsView } from './CardsScreen.tsx'
import { CardTransactionForm } from './CardTransactionForm.tsx'
import { EntriesScreen, statusButtonId } from './EntriesScreen.tsx'
import { EntryForm } from './EntryForm.tsx'
import { monthLabel, statusLabel } from './format.ts'
import { Icon } from './Icon.tsx'
import { NextMonthDialog } from './NextMonthDialog.tsx'
import { Overview } from './Overview.tsx'
import { PastMonthDialog } from './PastMonthDialog.tsx'
import { screenHref, useScreen } from './screen.ts'
import type { Screen } from './screen.ts'
import { SettingsScreen } from '../settings/SettingsScreen.tsx'
import { AccountsSection } from './sections.tsx'
import { useIsWide } from './useIsWide.ts'

interface Props {
  budget: Budget
  month: MonthKey
  signedInMemberId: string
  /** Changes are kept here because the connection failed. */
  isWaiting: boolean
  /** Why the last change was taken back. */
  saveError: string | null
  onMonthChange: (month: MonthKey) => void
  onChange: (change: Change) => void
  onRetry: () => void
  onRefresh: () => void
  /** Returns why it failed, or null when the month exists now. */
  onCreateMonth: (month: MonthKey) => Promise<string | null>
  /** Same, for an empty month before the latest one. */
  onAddPastMonth: (month: MonthKey) => Promise<string | null>
  onDismissError: () => void
  onSignOut: () => void
}

type OpenForm =
  | { kind: 'entry'; entry: Entry; isNew: boolean }
  | { kind: 'cardTransaction'; transaction: CardTransaction; isNew: boolean }

/** Shown for a moment after ticking an item, which moves it to another group. */
interface Toast {
  text: string
  itemId: string
  undo: Change
}

const TOAST_MS = 6000

const NAV: [Screen, string][] = [
  ['overview', 'ภาพรวม'],
  ['entries', 'รายการ'],
  ['cards', 'บัตร'],
  ['savings', 'เงินเก็บ'],
]

export function MonthPage(props: Props) {
  const { budget, month, signedInMemberId, isWaiting, saveError, onMonthChange, onChange } = props
  const { months } = budget
  const screen = useScreen()
  const [form, setForm] = useState<OpenForm | null>(null)
  const [memberId, setMemberId] = useState(signedInMemberId)
  const [toast, setToast] = useState<Toast | null>(null)
  const index = months.indexOf(month)
  const nextMonth = addMonths(months[months.length - 1], 1)
  const [monthToCreate, setMonthToCreate] = useState<MonthKey | null>(null)
  const [showsAddMenu, setShowsAddMenu] = useState(false)
  const [cardsView, setCardsView] = useState<CardsView>('cards')
  const isWide = useIsWide()
  const [isAddingPast, setIsAddingPast] = useState(false)
  const closeForm = () => setForm(null)
  // Part payments replaced by a tap on "paid", so that a second tap brings them back.
  const partPayments = useRef(new Map<string, Satang>())

  // Braces matter: newer browsers return a promise here, which is not a clean-up function.
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [screen])

  // The ticked row was moved, which drops keyboard focus: put it back.
  useEffect(() => {
    if (!toast) return
    if (document.activeElement === document.body) {
      document.getElementById(statusButtonId(toast.itemId))?.focus({ preventScroll: true })
    }
    const timer = setTimeout(() => setToast(null), TOAST_MS)
    return () => clearTimeout(timer)
  }, [toast])

  /** Any other change could make the offered undo wrong. */
  function change(next: Change) {
    setToast(null)
    onChange(next)
  }

  function toggleEntry({ id, type, description, isSettled }: Entry) {
    const toggle: Change = { type: 'toggleSettled', id }
    onChange(toggle)
    setToast({ text: `${description}: ${statusLabel(type, !isSettled)}`, itemId: id, undo: toggle })
  }

  function toggleCardPaid(bill: CardBill) {
    const { card, cashback, isPaid, paid } = bill
    const key = `${month} ${card.id}`
    const amount = toggledPayment(bill, partPayments.current.get(key))
    if (amount === null) return
    if (!isPaid) partPayments.current.set(key, paid)
    const setPaid = (value: Satang): Change => ({
      type: 'setCardPayment',
      payment: { month, cardId: card.id, amount: value, cashback },
    })
    onChange(setPaid(amount))
    setToast({ text: `${card.name}: ${statusLabel('expense', !isPaid)}`, itemId: card.id, undo: setPaid(paid) })
  }

  function reviewNextMonth() {
    // The review should include what the other person has just changed.
    props.onRefresh()
    setMonthToCreate(nextMonth)
  }

  const blank = () => ({
    id: newId(),
    month,
    seriesId: null,
    description: '',
    amount: 0,
    repeat: { kind: 'once' as const },
  })

  function addEntry(type: Entry['type']) {
    const accounts = { fromAccountId: null, toAccountId: null }
    const entry: Entry = { ...blank(), ...accounts, memberId, type, target: null, isSettled: false }
    setForm({ kind: 'entry', isNew: true, entry })
  }

  const addCardTransaction = () =>
    setForm({ kind: 'cardTransaction', isNew: true, transaction: { ...blank(), cardId: '' } })

  function addFromMenu(item: NewItem) {
    setShowsAddMenu(false)
    if (item === 'cardTransaction') addCardTransaction()
    else addEntry(item)
  }

  /** A phone can add from any screen, so go to where the new item is. */
  function showSaved(saved: OpenForm) {
    if (!saved.isNew || isWide) return
    if (saved.kind === 'entry') {
      setMemberId(saved.entry.memberId)
      window.location.hash = screenHref('entries')
    } else {
      setCardsView('transactions')
      window.location.hash = screenHref('cards')
    }
  }

  return (
    <>
      <header className="topbar">
        <div className="topbar-content">
          <div className="month-switch">
            <button
              type="button"
              aria-label="เดือนก่อน"
              disabled={index <= 0}
              onClick={() => onMonthChange(months[index - 1])}
            >
              <Icon name="previous" />
            </button>
            <h1 aria-live="polite">{monthLabel(month)}</h1>
            {index < months.length - 1 ? (
              <button type="button" aria-label="เดือนถัดไป" onClick={() => onMonthChange(months[index + 1])}>
                <Icon name="next" />
              </button>
            ) : (
              <button type="button" aria-label={`สร้างเดือน${monthLabel(nextMonth)}`} onClick={reviewNextMonth}>
                <Icon name="addMonth" />
              </button>
            )}
          </div>
          {/* At the bottom of the screen on a phone. */}
          <nav aria-label="หน้าหลัก">
            {NAV.map(([name, label]) => (
              <a key={name} href={screenHref(name)} aria-current={name === screen ? 'page' : undefined}>
                <Icon name={name} />
                {label}
              </a>
            ))}
            {!isWide && (
              <button type="button" aria-label="เพิ่มรายการ" onClick={() => setShowsAddMenu(true)}>
                <Icon name="add" />
              </button>
            )}
          </nav>
          <a
            className="settings-link"
            href={screenHref('settings')}
            aria-label="ตั้งค่า"
            aria-current={screen === 'settings' ? 'page' : undefined}
          >
            <Icon name="settings" />
          </a>
        </div>
        {/* In the header, so that it stays in view. */}
        <div className="save-problem" role="alert">
          {saveError ? (
            <p>
              <span>{saveError} หน้าจอกลับเป็นข้อมูลล่าสุดในระบบแล้ว</span>
              <button type="button" className="button" onClick={props.onDismissError}>
                รับทราบ
              </button>
            </p>
          ) : (
            isWaiting && (
              <p>
                <span>ยังไม่ได้บันทึก เพราะเชื่อมต่อฐานข้อมูลไม่ได้ อย่าเพิ่งปิดหน้านี้</span>
                <button type="button" className="button" onClick={props.onRetry}>
                  ลองใหม่
                </button>
              </p>
            )
          )}
        </div>
      </header>

      <main>
        {screen === 'overview' && (
          <>
            <Overview budget={budget} month={month} />
            <div className="month-actions">
              {index === months.length - 1 && (
                <button type="button" className="button" onClick={reviewNextMonth}>
                  สร้างเดือน{monthLabel(nextMonth)}
                </button>
              )}
              <button type="button" className="button" onClick={() => setIsAddingPast(true)}>
                เพิ่มเดือนย้อนหลัง
              </button>
            </div>
          </>
        )}
        {screen === 'entries' && (
          <>
            <AddButton label="เพิ่มรายได้หรือรายจ่าย" onClick={() => addEntry('expense')} />
            <EntriesScreen
              budget={budget}
              month={month}
              memberId={memberId}
              onMemberChange={setMemberId}
              onEdit={(entry) => setForm({ kind: 'entry', entry, isNew: false })}
              onToggle={toggleEntry}
              onToggleCard={toggleCardPaid}
            />
          </>
        )}
        {screen === 'cards' && (
          <>
            <AddButton label="เพิ่มรายการใช้บัตร" onClick={addCardTransaction} />
            <CardsScreen
              budget={budget}
              month={month}
              view={cardsView}
              onViewChange={setCardsView}
              onPay={(payment) => change({ type: 'setCardPayment', payment })}
              onEdit={(transaction) => setForm({ kind: 'cardTransaction', transaction, isNew: false })}
            />
          </>
        )}
        {screen === 'savings' && <AccountsSection budget={budget} month={month} />}
        {screen === 'settings' && (
          <SettingsScreen
            budget={budget}
            memberId={signedInMemberId}
            onChange={change}
            onSignOut={props.onSignOut}
          />
        )}
      </main>

      <div className="toast-area" role="status">
        {/* After a refused change the undo would no longer fit. */}
        {toast && !saveError && (
          <div className="toast">
            <span>{toast.text}</span>
            <button type="button" onClick={() => change(toast.undo)}>
              เลิกทำ
            </button>
          </div>
        )}
      </div>

      {showsAddMenu && <AddMenu onChoose={addFromMenu} onClosed={() => setShowsAddMenu(false)} />}
      {monthToCreate && (
        <NextMonthDialog
          budget={budget}
          month={monthToCreate}
          onCreate={props.onCreateMonth}
          onOpenMonth={onMonthChange}
          onClosed={() => setMonthToCreate(null)}
        />
      )}
      {isAddingPast && (
        <PastMonthDialog
          months={months}
          onAdd={props.onAddPastMonth}
          onOpenMonth={onMonthChange}
          onClosed={() => setIsAddingPast(false)}
        />
      )}
      {form?.kind === 'entry' && (
        <EntryForm
          key={form.entry.id}
          budget={budget}
          entry={form.entry}
          isNew={form.isNew}
          onSave={(entry, scope) => {
            change({ type: 'saveEntry', entry, scope })
            showSaved({ ...form, entry })
          }}
          onDelete={(id, scope) => change({ type: 'deleteEntry', id, scope })}
          onClosed={closeForm}
        />
      )}
      {form?.kind === 'cardTransaction' && (
        <CardTransactionForm
          key={form.transaction.id}
          budget={budget}
          transaction={form.transaction}
          isNew={form.isNew}
          onSave={(transaction, scope) => {
            change({ type: 'saveCardTransaction', transaction, scope })
            showSaved({ ...form, transaction })
          }}
          onDelete={(id, scope) => change({ type: 'deleteCardTransaction', id, scope })}
          onClosed={closeForm}
        />
      )}
    </>
  )
}

function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <div className="add-bar wide-only">
      <button type="button" className="button primary" onClick={onClick}>
        <Icon name="add" />
        {label}
      </button>
    </div>
  )
}

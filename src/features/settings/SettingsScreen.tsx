// Cards and savings accounts. They are retired, never deleted, so old months keep their figures.
import { useState } from 'react'
import { newId } from '../../data/change.ts'
import type { Change } from '../../data/change.ts'
import { formatSatang } from '../../domain/money.ts'
import type { Budget, Card, SavingsAccount } from '../../domain/types.ts'
import { ChoiceField, FormDialog, TextField } from '../month/fields.tsx'
import { parseAmountInput } from '../month/format.ts'
import { isAccountNameTaken, isCardNameTaken, readDueDay } from './validate.ts'

type OpenForm =
  | { kind: 'card'; item: Card; isNew: boolean }
  | { kind: 'account'; item: SavingsAccount; isNew: boolean }

interface Props {
  budget: Budget
  /** Who a new card or account belongs to at first. */
  memberId: string
  onChange: (change: Change) => void
  onSignOut: () => void
}

export function SettingsScreen({ budget, memberId, onChange, onSignOut }: Props) {
  const [form, setForm] = useState<OpenForm | null>(null)
  const blank = () => ({ id: newId(), name: '', ownerId: memberId, initialBalance: 0, isActive: true })
  const ownerName = (id: string) => budget.members.find((m) => m.id === id)?.name ?? ''

  return (
    <>
      <OwnedSection
        id="settings-cards"
        title="บัตรเครดิต"
        addLabel="เพิ่มบัตร"
        empty="ยังไม่มีบัตร"
        items={budget.cards}
        details={(card) => [
          `เจ้าของ ${ownerName(card.ownerId)}`,
          card.dueDay === null ? 'ไม่ระบุวันครบกำหนด' : `ครบกำหนดวันที่ ${card.dueDay}`,
          `ยอดค้างเริ่มต้น ${formatSatang(card.initialBalance)}`,
        ]}
        onAdd={() => setForm({ kind: 'card', isNew: true, item: { ...blank(), dueDay: null } })}
        onEdit={(item) => setForm({ kind: 'card', isNew: false, item })}
      />
      <OwnedSection
        id="settings-accounts"
        title="บัญชีเก็บเงิน"
        addLabel="เพิ่มบัญชี"
        empty="ยังไม่มีบัญชีเก็บเงิน"
        items={budget.accounts}
        details={(account) => [
          `เจ้าของ ${ownerName(account.ownerId)}`,
          `ยอดเริ่มต้น ${formatSatang(account.initialBalance)}`,
        ]}
        onAdd={() => setForm({ kind: 'account', isNew: true, item: blank() })}
        onEdit={(item) => setForm({ kind: 'account', isNew: false, item })}
      />
      <section aria-labelledby="settings-user">
        <h2 id="settings-user">การใช้งาน</h2>
        <p className="hint">ล็อกอินอยู่ในชื่อ {ownerName(memberId)}</p>
        <button type="button" className="button" onClick={onSignOut}>
          ออกจากระบบในเครื่องนี้
        </button>
      </section>

      {form && <OwnedForm key={form.item.id} budget={budget} form={form} onChange={onChange} onClosed={() => setForm(null)} />}
    </>
  )
}

interface SectionProps<T> {
  id: string
  title: string
  addLabel: string
  empty: string
  items: T[]
  details: (item: T) => string[]
  onAdd: () => void
  onEdit: (item: T) => void
}

function OwnedSection<T extends SavingsAccount>(props: SectionProps<T>) {
  const { id, title, addLabel, empty, items, details, onAdd, onEdit } = props
  const inUseFirst = [...items.filter((i) => i.isActive), ...items.filter((i) => !i.isActive)]

  return (
    <section aria-labelledby={id}>
      <div className="section-heading">
        <h2 id={id}>{title}</h2>
        <button type="button" className="button" onClick={onAdd}>
          {addLabel}
        </button>
      </div>
      {items.length === 0 ? (
        <p className="empty">{empty}</p>
      ) : (
        <ul className="settings-list">
          {inUseFirst.map((item) => (
            <li key={item.id}>
              <button type="button" className="row-link" onClick={() => onEdit(item)}>
                {item.name}
              </button>
              {!item.isActive && <span className="tag">เลิกใช้แล้ว</span>}
              <span className="details">{details(item).join(' · ')}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

interface FormProps {
  budget: Budget
  form: OpenForm
  onChange: (change: Change) => void
  onClosed: () => void
}

function OwnedForm({ budget, form, onChange, onClosed }: FormProps) {
  const { kind, item, isNew } = form
  const isCard = kind === 'card'
  const [name, setName] = useState(item.name)
  const [ownerId, setOwnerId] = useState(item.ownerId)
  const [balance, setBalance] = useState(formatSatang(item.initialBalance))
  const [dueDay, setDueDay] = useState(isCard ? String(item.dueDay ?? '') : '')
  const [isActive, setIsActive] = useState(item.isActive)
  const [showErrors, setShowErrors] = useState(false)

  const parsedBalance = parseAmountInput(balance.trim() === '' ? '0' : balance)
  const parsedDueDay = readDueDay(dueDay)
  const draft = {
    id: item.id,
    name: name.trim(),
    ownerId,
    initialBalance: parsedBalance.ok ? parsedBalance.satang : 0,
    isActive,
  }
  const card: Card = { ...draft, dueDay: parsedDueDay.ok ? parsedDueDay.day : null }
  const isTaken = isCard ? isCardNameTaken(budget.cards, card) : isAccountNameTaken(budget.accounts, draft)
  const nameError = !draft.name ? 'กรอกชื่อ' : isTaken ? 'มีชื่อนี้อยู่แล้ว' : undefined
  const noun = isCard ? 'บัตร' : 'บัญชีเก็บเงิน'

  function validate(): boolean {
    const isValid = !nameError && parsedBalance.ok && parsedDueDay.ok
    setShowErrors(!isValid)
    return isValid
  }

  return (
    <FormDialog
      title={`${isNew ? 'เพิ่ม' : 'แก้ไข'}${noun}`}
      validate={validate}
      onSave={() => onChange(isCard ? { type: 'saveCard', card } : { type: 'saveAccount', account: draft })}
      isRecurring={false}
      asksSaveScope={false}
      onClosed={onClosed}
    >
      <TextField
        label={`ชื่อ${noun}`}
        value={name}
        onChange={setName}
        error={showErrors ? nameError : undefined}
      />
      <ChoiceField
        label="เจ้าของ"
        value={ownerId}
        onChange={setOwnerId}
        options={budget.members.map((m) => ({ value: m.id, label: m.name }))}
      />
      <TextField
        label={isCard ? 'ยอดค้างก่อนเดือนแรก (บาท)' : 'ยอดเงินก่อนเดือนแรก (บาท)'}
        numeric="money"
        value={balance}
        onChange={setBalance}
        error={showErrors && !parsedBalance.ok ? parsedBalance.error : undefined}
        hint={`ยอดที่มีอยู่ก่อนเริ่มใช้ระบบนี้ ถ้าไม่มีใส่ 0`}
      />
      {isCard && (
        <TextField
          label="วันครบกำหนดชำระ (ไม่บังคับ)"
          numeric="integer"
          value={dueDay}
          onChange={setDueDay}
          error={showErrors && !parsedDueDay.ok ? 'กรอกวันที่ 1 ถึง 31' : undefined}
        />
      )}
      {!isNew && (
        <>
          <p className="hint">การเปลี่ยนเจ้าของหรือยอดเริ่มต้น มีผลกับยอดของทุกเดือน รวมเดือนที่ผ่านมาแล้ว</p>
          <ChoiceField
            label="สถานะ"
            value={isActive ? 'active' : 'retired'}
            onChange={(value) => setIsActive(value === 'active')}
            options={[
              { value: 'active', label: 'ใช้งานอยู่' },
              { value: 'retired', label: 'เลิกใช้แล้ว' },
            ]}
          />
        </>
      )}
      {!isNew && !isActive && (
        <p className="hint">ยอดเดิมยังนับอยู่ครบทุกเดือน แต่จะไม่ขึ้นให้เลือกในรายการใหม่</p>
      )}
    </FormDialog>
  )
}

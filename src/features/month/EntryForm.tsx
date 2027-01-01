import { useState } from 'react'
import { formatSatang } from '../../domain/money.ts'
import { isSameRepeat } from '../../domain/recurring.ts'
import type { Scope } from '../../domain/recurring.ts'
import type { Budget, Entry } from '../../domain/types.ts'
import { ComboField } from './ComboField.tsx'
import { ChoiceField, FormDialog, RepeatField, TextField, readRepeat, repeatDraft } from './fields.tsx'
import { monthLabel, parseAmountInput, typeLabel } from './format.ts'
import { useIsWide } from './useIsWide.ts'

interface Props {
  budget: Budget
  entry: Entry
  isNew: boolean
  onSave: (entry: Entry, scope: Scope) => void
  onDelete: (id: string, scope: Scope) => void
  onClosed: () => void
}

export function EntryForm({ budget, entry, isNew, onSave, onDelete, onClosed }: Props) {
  const [memberId, setMemberId] = useState(entry.memberId)
  const [type, setType] = useState(entry.type)
  const [description, setDescription] = useState(entry.description)
  const [amount, setAmount] = useState(isNew ? '' : formatSatang(entry.amount))
  const [target, setTarget] = useState(entry.target === null ? '' : formatSatang(entry.target))
  const [from, setFrom] = useState(entry.fromAccountId ?? '')
  const [to, setTo] = useState(entry.toAccountId ?? '')
  const [repeat, setRepeat] = useState(repeatDraft(entry.repeat))
  const isWide = useIsWide()
  const [showErrors, setShowErrors] = useState(false)
  const [showsMore, setShowsMore] = useState(target !== '' || from !== '' || to !== '')

  const parsedAmount = parseAmountInput(amount)
  const parsedTarget = target.trim() === '' ? null : parseAmountInput(target)
  const parsedRepeat = readRepeat(repeat)

  // Retired accounts are offered only where they are already in use.
  const accountOptions = (current: string | null) =>
    budget.accounts
      .filter((a) => a.isActive || a.id === current)
      .map((a) => ({ value: a.id, label: a.name }))

  const accountName = (id: string) => budget.accounts.find((a) => a.id === id)?.name
  // Named while folded away, so that nothing saved is out of sight.
  const chosen = [
    target.trim() && `เป้าหมาย ${target}`,
    from && `จ่ายจาก ${accountName(from)}`,
    to && `เก็บเข้า ${accountName(to)}`,
  ]
    .filter(Boolean)
    .join(' · ')

  const isRecurring = entry.seriesId !== null

  function validate(): boolean {
    const isValid = description.trim() !== '' && parsedAmount.ok && parsedTarget?.ok !== false && parsedRepeat !== null
    setShowErrors(!isValid)
    if (parsedTarget?.ok === false) setShowsMore(true)
    return isValid
  }

  function save(scope: Scope) {
    if (!parsedAmount.ok || parsedTarget?.ok === false || !parsedRepeat) return
    const saved: Entry = {
      ...entry,
      memberId,
      type,
      description: description.trim(),
      amount: parsedAmount.satang,
      target: parsedTarget?.satang ?? null,
      fromAccountId: from || null,
      toAccountId: to || null,
      repeat: parsedRepeat,
    }
    onSave(saved, scope)
  }

  const descriptionField = (
    <TextField
      label="รายการ"
      value={description}
      onChange={setDescription}
      error={showErrors && !description.trim() ? 'กรอกชื่อรายการ' : undefined}
    />
  )
  const amountField = (
    <TextField
      label="จำนวนเงิน (บาท)"
      numeric="money"
      isProminent
      value={amount}
      onChange={setAmount}
      error={showErrors && !parsedAmount.ok ? parsedAmount.error : undefined}
    />
  )

  return (
    <FormDialog
      title={isNew ? `เพิ่ม${typeLabel(type)}` : 'แก้ไขรายการ'}
      validate={validate}
      onSave={save}
      onDelete={isNew ? undefined : (scope) => onDelete(entry.id, scope)}
      isRecurring={isRecurring}
      asksSaveScope={isRecurring && parsedRepeat !== null && isSameRepeat(entry.repeat, parsedRepeat)}
      onClosed={onClosed}
    >
      {isNew && <p className="hint">บันทึกในเดือน{monthLabel(entry.month)}</p>}
      <div className="field-pair">
        <ChoiceField
          label="ประเภท"
          value={type}
          onChange={setType}
          options={[
            { value: 'income', label: 'รายได้' },
            { value: 'expense', label: 'รายจ่าย' },
          ]}
        />
        <ChoiceField
          label="ผู้เกี่ยวข้อง"
          value={memberId}
          onChange={setMemberId}
          options={budget.members.map((m) => ({ value: m.id, label: m.name }))}
        />
      </div>
      {!isWide && amountField}
      {descriptionField}
      {isWide && amountField}
      <RepeatField value={repeat} onChange={setRepeat} invalid={showErrors && !parsedRepeat} isRecurring={isRecurring} />
      <details className="more" open={showsMore} onToggle={(e) => setShowsMore(e.currentTarget.open)}>
        <summary>
          ตัวเลือกเพิ่มเติม
          {!showsMore && <span className="details">{chosen || 'เป้าหมาย, บัญชีเก็บเงิน'}</span>}
        </summary>
        <TextField
          label="เป้าหมาย (ไม่บังคับ)"
          numeric="money"
          value={target}
          onChange={setTarget}
          error={showErrors && parsedTarget?.ok === false ? parsedTarget.error : undefined}
        />
        <ComboField
          isOptional
          label="จ่ายจากบัญชีเก็บเงิน"
          empty="ไม่ได้ใช้เงินเก็บ"
          value={from}
          options={accountOptions(entry.fromAccountId)}
          onChange={(id) => {
            setFrom(id)
            if (id) setTo('')
          }}
        />
        <ComboField
          isOptional
          label="เก็บเข้าบัญชีเก็บเงิน"
          empty="ไม่ได้เก็บเงิน"
          value={to}
          options={accountOptions(entry.toAccountId)}
          onChange={(id) => {
            setTo(id)
            if (id) setFrom('')
          }}
        />
        <p className="hint">เลือกได้บัญชีเดียว ถ้าโอนระหว่างบัญชีเก็บเงิน ให้กรอกเป็น 2 รายการ</p>
      </details>
    </FormDialog>
  )
}

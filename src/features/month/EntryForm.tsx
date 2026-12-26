import { useState } from 'react'
import { isSameRepeat } from '../../domain/recurring.ts'
import type { Scope } from '../../domain/recurring.ts'
import type { Budget, Entry } from '../../domain/types.ts'
import { ChoiceField, FormDialog, RepeatField, SelectField, TextField, readRepeat, repeatDraft } from './fields.tsx'
import { amountInputText, monthLabel, parseAmountInput, typeLabel } from './format.ts'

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
  const [amount, setAmount] = useState(isNew ? '' : amountInputText(entry.amount))
  const [target, setTarget] = useState(entry.target === null ? '' : amountInputText(entry.target))
  const [from, setFrom] = useState(entry.fromAccountId ?? '')
  const [to, setTo] = useState(entry.toAccountId ?? '')
  const [repeat, setRepeat] = useState(repeatDraft(entry.repeat))
  const [showErrors, setShowErrors] = useState(false)

  const parsedAmount = parseAmountInput(amount)
  const parsedTarget = target.trim() === '' ? null : parseAmountInput(target)
  const parsedRepeat = readRepeat(repeat)

  // Retired accounts are offered only where they are already in use.
  const accountOptions = (current: string | null) =>
    budget.accounts
      .filter((a) => a.isActive || a.id === current)
      .map((a) => ({ value: a.id, label: a.name }))

  const isRecurring = entry.seriesId !== null

  function validate(): boolean {
    const isValid = description.trim() !== '' && parsedAmount.ok && parsedTarget?.ok !== false && parsedRepeat !== null
    setShowErrors(!isValid)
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
      <TextField
        label="รายการ"
        value={description}
        onChange={setDescription}
        error={showErrors && !description.trim() ? 'กรอกชื่อรายการ' : undefined}
      />
      <div className="field-pair">
        <TextField
          label="จำนวนเงิน (บาท)"
          numeric="decimal"
          value={amount}
          onChange={setAmount}
          error={showErrors && !parsedAmount.ok ? parsedAmount.error : undefined}
        />
        <TextField
          label="เป้าหมาย (ไม่บังคับ)"
          numeric="decimal"
          value={target}
          onChange={setTarget}
          error={showErrors && parsedTarget?.ok === false ? parsedTarget.error : undefined}
        />
      </div>
      <SelectField
        label="จ่ายจากบัญชีเก็บเงิน"
        empty="ไม่ได้ใช้เงินเก็บ"
        value={from}
        options={accountOptions(entry.fromAccountId)}
        onChange={(id) => {
          setFrom(id)
          if (id) setTo('')
        }}
      />
      <SelectField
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
      <RepeatField value={repeat} onChange={setRepeat} invalid={showErrors && !parsedRepeat} isRecurring={isRecurring} />
    </FormDialog>
  )
}

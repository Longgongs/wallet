import { useState } from 'react'
import { formatSatang } from '../../domain/money.ts'
import { isSameRepeat } from '../../domain/recurring.ts'
import type { Scope } from '../../domain/recurring.ts'
import type { Budget, CardTransaction } from '../../domain/types.ts'
import { ComboField } from './ComboField.tsx'
import { FormDialog, RepeatField, TextField, readRepeat, repeatDraft } from './fields.tsx'
import { cardLabel, monthLabel, parseAmountInput } from './format.ts'
import { useIsWide } from './useIsWide.ts'

interface Props {
  budget: Budget
  transaction: CardTransaction
  isNew: boolean
  onSave: (transaction: CardTransaction, scope: Scope) => void
  onDelete: (id: string, scope: Scope) => void
  onClosed: () => void
}

export function CardTransactionForm({ budget, transaction, isNew, onSave, onDelete, onClosed }: Props) {
  const [description, setDescription] = useState(transaction.description)
  const [cardId, setCardId] = useState(transaction.cardId)
  const [amount, setAmount] = useState(isNew ? '' : formatSatang(transaction.amount))
  const [repeat, setRepeat] = useState(repeatDraft(transaction.repeat))
  const isWide = useIsWide()
  const [showErrors, setShowErrors] = useState(false)

  const parsedAmount = parseAmountInput(amount)
  const parsedRepeat = readRepeat(repeat)

  const isRecurring = transaction.seriesId !== null

  function validate(): boolean {
    const isValid = description.trim() !== '' && cardId !== '' && parsedAmount.ok && parsedRepeat !== null
    setShowErrors(!isValid)
    return isValid
  }

  function save(scope: Scope) {
    if (!parsedAmount.ok || !parsedRepeat) return
    const saved: CardTransaction = {
      ...transaction,
      description: description.trim(),
      cardId,
      amount: parsedAmount.satang,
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
      title={isNew ? 'เพิ่มรายการใช้บัตร' : 'แก้ไขรายการใช้บัตร'}
      validate={validate}
      onSave={save}
      onDelete={isNew ? undefined : (scope) => onDelete(transaction.id, scope)}
      isRecurring={isRecurring}
      asksSaveScope={isRecurring && parsedRepeat !== null && isSameRepeat(transaction.repeat, parsedRepeat)}
      onClosed={onClosed}
    >
      <p className="hint">บันทึกในเดือน{monthLabel(transaction.month)}</p>
      {!isWide && amountField}
      {descriptionField}
      <ComboField
        label="บัตร"
        empty="เลือกบัตร"
        value={cardId}
        onChange={setCardId}
        options={budget.cards
          .filter((c) => c.isActive || c.id === transaction.cardId)
          .map((c) => ({ value: c.id, label: cardLabel(c, budget.members) }))}
        error={showErrors && !cardId ? 'เลือกบัตรที่ใช้' : undefined}
      />
      {isWide && amountField}
      <RepeatField value={repeat} onChange={setRepeat} invalid={showErrors && !parsedRepeat} isRecurring={isRecurring} />
    </FormDialog>
  )
}

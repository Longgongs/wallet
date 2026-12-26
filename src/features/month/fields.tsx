// Form building blocks shared by the entry and card transaction forms.
import { useEffect, useId, useRef, useState } from 'react'
import type { ComponentProps, ReactNode } from 'react'
import type { Scope } from '../../domain/recurring.ts'
import { formatSatang } from '../../domain/money.ts'
import type { Repeat } from '../../domain/types.ts'
import { Dialog } from './Dialog.tsx'
import { groupDigits, parseAmountInput } from './format.ts'

interface FormDialogProps {
  title: string
  children: ReactNode
  /** Returns whether the values can be saved, and shows the errors if not. */
  validate: () => boolean
  onSave: (scope: Scope) => void
  onDelete?: (scope: Scope) => void
  /** The item repeats, so deleting it asks which months to delete. */
  isRecurring: boolean
  /** Saving asks which months to change. */
  asksSaveScope: boolean
  onClosed: () => void
}

export function FormDialog({
  title,
  children,
  validate,
  onSave,
  onDelete,
  isRecurring,
  asksSaveScope,
  onClosed,
}: FormDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const form = useRef<HTMLFormElement>(null)
  const titleId = useId()
  const [step, setStep] = useState<'edit' | 'saveScope' | 'delete'>('edit')

  // The questions appear at the bottom, which may be off screen on a phone.
  useEffect(() => {
    if (step !== 'edit') form.current?.querySelector('.question')?.scrollIntoView({ block: 'nearest' })
  }, [step])

  const close = () => dialog.current?.close()

  function save(scope?: Scope) {
    if (!validate()) {
      setStep('edit')
      // Errors appear on the next render, so look for them after it.
      requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus())
    } else if (asksSaveScope && !scope) {
      setStep('saveScope')
    } else {
      onSave(scope ?? 'future')
      close()
    }
  }

  function remove(scope: Scope) {
    onDelete?.(scope)
    close()
  }

  const asksSave = step === 'saveScope' && asksSaveScope

  return (
    <Dialog ref={dialog} titleId={titleId} onClosed={onClosed}>
      <form
        ref={form}
        onSubmit={(event) => {
          event.preventDefault()
          save()
        }}
        noValidate
      >
        <h2 id={titleId}>{title}</h2>
        {children}
        {!asksSave && step !== 'delete' && (
          <>
            <div className="form-actions">
              <button type="button" className="button" onClick={close}>
                ยกเลิก
              </button>
              <button type="submit" className="button primary">
                บันทึก
              </button>
            </div>
            {onDelete && (
              <button type="button" className="button danger-text" onClick={() => setStep('delete')}>
                ลบรายการนี้
              </button>
            )}
          </>
        )}
        {asksSave && (
          <div className="question">
            <p role="alert">รายการนี้เป็นรายการประจำ ให้แก้เดือนไหน?</p>
            <button type="button" className="button" onClick={() => save('this')}>
              เฉพาะเดือนนี้
            </button>
            <button type="button" className="button" onClick={() => save('future')}>
              เดือนนี้และเดือนต่อๆ ไป
            </button>
            <button type="button" className="button plain" onClick={() => setStep('edit')}>
              กลับไปแก้ต่อ
            </button>
          </div>
        )}
        {step === 'delete' && (
          <div className="question">
            <p role="alert">
              {isRecurring && 'รายการนี้เป็นรายการประจำ ให้ลบเดือนไหน? '}ลบแล้วเรียกคืนไม่ได้
            </p>
            <button type="button" className="button danger" onClick={() => remove('this')}>
              {isRecurring ? 'ลบเฉพาะเดือนนี้' : 'ยืนยันลบ'}
            </button>
            {isRecurring && (
              <button type="button" className="button danger" onClick={() => remove('future')}>
                ลบเดือนนี้และเดือนต่อๆ ไป
              </button>
            )}
            <button type="button" className="button plain" onClick={() => setStep('edit')}>
              ไม่ลบ
            </button>
          </div>
        )}
      </form>
    </Dialog>
  )
}

interface MoneyInputProps extends Omit<ComponentProps<'input'>, 'value' | 'onChange'> {
  value: string
  onChange: (value: string) => void
}

/** Groups thousands while typing, and completes the two decimals on leaving. */
export function MoneyInput({ value, onChange, onBlur, ...props }: MoneyInputProps) {
  return (
    <input
      {...props}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      value={value}
      onChange={(e) => {
        const input = e.target
        const deletedForward = (e.nativeEvent as InputEvent).inputType === 'deleteContentForward'
        const { text, caret } = groupDigits(input.value, input.selectionStart ?? input.value.length, deletedForward)
        // Written here as well, because React moves the caret to the end when it changes the text itself.
        if (text !== input.value) {
          input.value = text
          input.setSelectionRange(caret, caret)
        }
        onChange(text)
      }}
      onFocus={(e) => e.target.select()}
      onBlur={(e) => {
        const parsed = parseAmountInput(value)
        if (parsed.ok) onChange(formatSatang(parsed.satang))
        onBlur?.(e)
      }}
    />
  )
}

interface TextFieldProps {
  label: string
  value: string
  onChange: (value: string) => void
  error?: string
  hint?: string
  /** Money, or a whole number. */
  numeric?: 'money' | 'integer'
  /** The main figure of the form. */
  isProminent?: boolean
}

export function TextField({ label, value, onChange, error, hint, numeric, isProminent }: TextFieldProps) {
  const id = useId()
  const shared = {
    id,
    value,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error || hint ? `${id}-note` : undefined,
  }
  return (
    <div className={isProminent ? 'field prominent' : 'field'}>
      <label htmlFor={id}>{label}</label>
      {numeric === 'money' ? (
        <MoneyInput {...shared} onChange={onChange} />
      ) : (
        <input
          {...shared}
          type="text"
          autoComplete="off"
          inputMode={numeric && 'numeric'}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      {(error || hint) && (
        <p id={`${id}-note`} className={error ? 'error' : 'hint'}>
          {error ?? hint}
        </p>
      )}
    </div>
  )
}

interface Option {
  value: string
  label: string
}

interface SelectFieldProps {
  label: string
  value: string
  onChange: (value: string) => void
  options: Option[]
  /** Label of the empty choice. */
  empty: string
  error?: string
}

export function SelectField({ label, value, onChange, options, empty, error }: SelectFieldProps) {
  const id = useId()
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-note` : undefined}
      >
        <option value="">{empty}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {error && (
        <p id={`${id}-note`} className="error">
          {error}
        </p>
      )}
    </div>
  )
}

interface ChoiceFieldProps<T extends string> {
  label: string
  value: T
  onChange: (value: T) => void
  options: { value: T; label: string }[]
}

export function ChoiceField<T extends string>({ label, value, onChange, options }: ChoiceFieldProps<T>) {
  const name = useId()
  return (
    <fieldset className="field">
      <legend>{label}</legend>
      <div className="choices">
        {options.map((o) => (
          <label key={o.value}>
            <input type="radio" name={name} checked={o.value === value} onChange={() => onChange(o.value)} />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export interface RepeatDraft {
  kind: Repeat['kind']
  no: string
  total: string
}

// oxlint-disable-next-line react/only-export-components
export function repeatDraft(repeat: Repeat): RepeatDraft {
  return repeat.kind === 'installment'
    ? { kind: repeat.kind, no: String(repeat.no), total: String(repeat.total) }
    : { kind: repeat.kind, no: '', total: '' }
}

/** Returns null when the installment numbers are not valid. */
// oxlint-disable-next-line react/only-export-components
export function readRepeat(draft: RepeatDraft): Repeat | null {
  if (draft.kind !== 'installment') return { kind: draft.kind }
  if (!/^\d{1,3}$/.test(draft.no.trim()) || !/^\d{1,3}$/.test(draft.total.trim())) return null
  const no = Number(draft.no)
  const total = Number(draft.total)
  return no >= 1 && no <= total ? { kind: 'installment', no, total } : null
}

interface RepeatFieldProps {
  value: RepeatDraft
  onChange: (value: RepeatDraft) => void
  invalid: boolean
  /** The saved item repeats, so making it one-time removes its later copies. */
  isRecurring: boolean
}

export function RepeatField({ value, onChange, invalid, isRecurring }: RepeatFieldProps) {
  return (
    <>
      <ChoiceField
        label="รอบ"
        value={value.kind}
        onChange={(kind) => onChange({ ...value, kind })}
        options={[
          { value: 'once', label: 'ครั้งเดียว' },
          { value: 'monthly', label: 'ทุกเดือน' },
          { value: 'installment', label: 'ผ่อน' },
        ]}
      />
      {value.kind === 'once' && isRecurring && (
        <p role="alert" className="error">
          เมื่อบันทึก รายการนี้จะถูกลบออกจากเดือนต่อๆ ไปทั้งหมด เดือนก่อนหน้ายังอยู่
        </p>
      )}
      {value.kind === 'monthly' && (
        <p className="hint">รายการประจำ จะขึ้นในเดือนต่อๆ ไปทุกเดือน จนกว่าจะลบหรือเปลี่ยนรอบ</p>
      )}
      {value.kind === 'installment' && <p className="hint">จะขึ้นในเดือนต่อๆ ไป และนับงวดเพิ่มให้จนครบ</p>}
      {value.kind === 'installment' && (
        <div className="field-pair">
          <TextField
            label="งวดที่"
            numeric="integer"
            value={value.no}
            onChange={(no) => onChange({ ...value, no })}
            error={invalid ? 'งวดต้องอยู่ระหว่าง 1 ถึงจำนวนงวด' : undefined}
          />
          <TextField
            label="จากทั้งหมดกี่งวด"
            numeric="integer"
            value={value.total}
            onChange={(total) => onChange({ ...value, total })}
          />
        </div>
      )}
    </>
  )
}

// Choosing a month, or a day of the month, from a calendar.
import { useEffect, useId, useRef, useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import type { MonthKey } from '../../domain/types.ts'
import { MONTHS, monthLabel } from './format.ts'
import { Icon } from './Icon.tsx'
import { Popup } from './Popup.tsx'

interface PickerProps {
  label: string
  /** The choice as text. */
  text: string
  /** Cells in a row, for the arrow keys. */
  columns: number
  /** The calendar. A press on anything marked `data-chooses` closes it. */
  children: ReactNode
}

function Picker({ label, text, columns, children }: PickerProps) {
  const id = useId()
  const field = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const [isOpen, setIsOpen] = useState(false)

  useEffect(() => {
    if (!isOpen) return
    const cells = field.current?.querySelector('.cells')
    const start = cells?.querySelector<HTMLElement>('[aria-pressed=true]') ?? cells?.querySelector<HTMLElement>('button:enabled')
    start?.focus()

    const onPointerDown = (event: PointerEvent) => {
      if (!field.current?.contains(event.target as Node)) setIsOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [isOpen])

  function close() {
    setIsOpen(false)
    button.current?.focus()
  }

  function onKeyDown(event: KeyboardEvent) {
    if (!isOpen) return
    if (event.key === 'Escape') {
      // Otherwise it would close the dialog around it as well.
      event.preventDefault()
      return close()
    }
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns }[event.key]
    const cells = [...(field.current?.querySelectorAll<HTMLButtonElement>('.cells button') ?? [])]
    const from = cells.indexOf(document.activeElement as HTMLButtonElement)
    if (!step || from < 0) return
    event.preventDefault()
    let to = from + step
    while (cells[to]?.disabled) to += step
    cells[to]?.focus()
  }

  return (
    <div
      ref={field}
      className="field"
      onKeyDown={onKeyDown}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setIsOpen(false)
      }}
    >
      <label id={`${id}-label`} htmlFor={id}>
        {label}
      </label>
      <button
        ref={button}
        id={id}
        type="button"
        className="control picker"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-labelledby={`${id}-label ${id}`}
        onClick={() => setIsOpen(!isOpen)}
      >
        <span>{text}</span>
        <Icon name="calendar" />
      </button>
      {isOpen && (
        <Popup
          anchor={button}
          role="dialog"
          aria-labelledby={`${id}-label`}
          className="calendar"
          tabIndex={-1}
          onClick={(event) => {
            if ((event.target as Element).closest('[data-chooses]')) close()
          }}
        >
          {children}
        </Popup>
      )}
    </div>
  )
}

interface MonthFieldProps {
  label: string
  value: MonthKey
  onChange: (value: MonthKey) => void
  firstYear: number
  lastYear: number
  isAllowed: (month: MonthKey) => boolean
}

export function MonthField({ label, ...calendar }: MonthFieldProps) {
  return (
    <Picker label={label} text={monthLabel(calendar.value)} columns={3}>
      <MonthCalendar {...calendar} />
    </Picker>
  )
}

function MonthCalendar({ value, onChange, firstYear, lastYear, isAllowed }: Omit<MonthFieldProps, 'label'>) {
  const [year, setYear] = useState(Number(value.slice(0, 4)))
  return (
    <>
      <div className="calendar-heading">
        <button type="button" aria-label="ปีก่อน" disabled={year <= firstYear} onClick={() => setYear(year - 1)}>
          <Icon name="previous" />
        </button>
        <span aria-live="polite">{year}</span>
        <button type="button" aria-label="ปีถัดไป" disabled={year >= lastYear} onClick={() => setYear(year + 1)}>
          <Icon name="next" />
        </button>
      </div>
      <div className="cells months">
        {MONTHS.map((name, i) => {
          const month = `${year}-${String(i + 1).padStart(2, '0')}-01`
          return (
            <button
              key={name}
              type="button"
              data-chooses
              disabled={!isAllowed(month)}
              aria-pressed={month === value}
              onClick={() => onChange(month)}
            >
              {name}
            </button>
          )
        })}
      </div>
    </>
  )
}

interface DayFieldProps {
  label: string
  /** A day of any month, or null for none. */
  value: number | null
  onChange: (value: number | null) => void
}

const DAYS = Array.from({ length: 31 }, (_, i) => i + 1)

export function DayField({ label, value, onChange }: DayFieldProps) {
  return (
    <Picker label={label} text={value === null ? 'ไม่ระบุ' : `วันที่ ${value} ของเดือน`} columns={7}>
      <div className="cells days">
        {DAYS.map((day) => (
          <button
            key={day}
            type="button"
            data-chooses
            aria-label={`วันที่ ${day}`}
            aria-pressed={day === value}
            onClick={() => onChange(day)}
          >
            {day}
          </button>
        ))}
      </div>
      <button type="button" className="button plain" data-chooses onClick={() => onChange(null)}>
        ไม่ระบุ
      </button>
    </Picker>
  )
}

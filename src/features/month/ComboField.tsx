import { useId, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { Dialog } from './Dialog.tsx'
import { matchOptions, readTyped } from './combo.ts'
import type { Option } from './combo.ts'
import { Icon } from './Icon.tsx'
import { Popup } from './Popup.tsx'
import { useIsWide } from './useIsWide.ts'

interface Props {
  label: string
  value: string
  onChange: (value: string) => void
  options: Option[]
  /** Shown while nothing is chosen. */
  empty: string
  /** Offers the empty choice in the list. */
  isOptional?: boolean
  error?: string
}

/** A list that narrows down while typing. Only what is on the list can be chosen. */
export function ComboField(props: Props) {
  return useIsWide() ? <ComboInput {...props} /> : <ComboSheet {...props} />
}

/** The list fills a phone screen, where the keyboard would cover one beside the field. */
function ComboSheet({ label, value, onChange, options, empty, isOptional, error }: Props) {
  const id = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const [isOpen, setIsOpen] = useState(false)
  const [query, setQuery] = useState('')
  const chosen = options.find((o) => o.value === value)?.label
  const matches = matchOptions(options, query)
  const items = isOptional && !query.trim() ? [{ value: '', label: empty }, ...matches] : matches

  function choose(next: string) {
    if (next !== value) onChange(next)
    dialog.current?.close()
  }

  return (
    <div className="field">
      <label id={`${id}-label`} htmlFor={id}>
        {label}
      </label>
      <button
        id={id}
        type="button"
        className="control picker"
        aria-haspopup="dialog"
        aria-labelledby={`${id}-label ${id}`}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-note` : undefined}
        onClick={() => {
          setQuery('')
          setIsOpen(true)
        }}
      >
        {chosen ? <span>{chosen}</span> : <span className="placeholder">{empty}</span>}
        <Icon name="expand" />
      </button>
      {error && (
        <p id={`${id}-note`} className="error">
          {error}
        </p>
      )}
      {isOpen && (
        <Dialog ref={dialog} titleId={`${id}-title`} className="full" onClosed={() => setIsOpen(false)}>
          <div className="full-heading">
            <h2 id={`${id}-title`}>{label}</h2>
            <button type="button" className="text-button" onClick={() => dialog.current?.close()}>
              ปิด
            </button>
          </div>
          <div className="field">
            <input
              type="search"
              aria-label={`ค้นหา${label}`}
              placeholder="พิมพ์เพื่อค้นหา"
              autoComplete="off"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
                // Chooses the only match, without sending the form around it.
                e.preventDefault()
                if (query.trim() && matches.length === 1) choose(matches[0].value)
              }}
            />
          </div>
          <ul className="full-options">
            {items.map((o) => (
              <li key={o.value}>
                <button type="button" aria-pressed={o.value === value} onClick={() => choose(o.value)}>
                  {o.label}
                  {o.value === value && <Icon name="check" />}
                </button>
              </li>
            ))}
          </ul>
          {items.length === 0 && <p className="empty">ไม่พบชื่อที่ตรงกัน</p>}
        </Dialog>
      )}
    </div>
  )
}

function ComboInput({ label, value, onChange, options, empty, isOptional, error }: Props) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [isOpen, setIsOpen] = useState(false)
  /** What is being typed, or null while the field shows the choice. */
  const [query, setQuery] = useState<string | null>(null)
  const [active, setActive] = useState(0)

  const chosen = options.find((o) => o.value === value)?.label ?? ''
  const matches = matchOptions(options, query ?? '')
  const items = isOptional && !query?.trim() ? [{ value: '', label: empty }, ...matches] : matches
  const optionId = (index: number) => `${id}-option-${index}`

  function open() {
    if (isOpen) return
    setIsOpen(true)
    setActive(Math.max(0, items.findIndex((o) => o.value === value)))
  }

  function close() {
    setIsOpen(false)
    setQuery(null)
  }

  function choose(next: string) {
    if (next !== value) onChange(next)
    close()
  }

  function move(index: number) {
    setActive(index)
    document.getElementById(optionId(index))?.scrollIntoView({ block: 'nearest' })
  }

  function onKeyDown(event: KeyboardEvent) {
    // Enter and the arrows also pick between suggestions of an input method.
    if (event.nativeEvent.isComposing) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!isOpen) open()
      else if (items.length > 0) move((active + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length)
    } else if (isOpen && event.key === 'Enter') {
      // Chooses, without sending the form.
      event.preventDefault()
      if (items[active]) choose(items[active].value)
    } else if (isOpen && event.key === 'Escape') {
      // Otherwise it would close the dialog around it as well.
      event.preventDefault()
      close()
    }
  }

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="combo">
        <input
          ref={input}
          id={id}
          type="text"
          className="control"
          role="combobox"
          autoComplete="off"
          aria-autocomplete="list"
          aria-expanded={isOpen}
          aria-controls={isOpen ? `${id}-list` : undefined}
          aria-activedescendant={isOpen && items[active] ? optionId(active) : undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-note` : undefined}
          placeholder={empty}
          value={query ?? chosen}
          onFocus={(e) => e.target.select()}
          onClick={open}
          onChange={(e) => {
            setQuery(e.target.value)
            setActive(0)
            setIsOpen(true)
          }}
          onKeyDown={onKeyDown}
          onBlur={() => {
            const typed = query === null ? undefined : readTyped(options, query)
            if (typed === undefined) close()
            else choose(typed)
          }}
        />
      </div>
      {isOpen && (
        <Popup
          anchor={input}
          id={`${id}-list`}
          role="listbox"
          aria-label={label}
          // Keeps the focus, and with it the list, while an option is pressed.
          onMouseDown={(e) => e.preventDefault()}
        >
          {items.map((o, i) => (
            <div
              key={o.value}
              id={optionId(i)}
              role="option"
              aria-selected={o.value === value}
              className={i === active ? 'option active' : 'option'}
              onClick={() => choose(o.value)}
            >
              {o.label}
            </div>
          ))}
          {items.length === 0 && <p className="hint">ไม่พบชื่อที่ตรงกัน</p>}
        </Popup>
      )}
      {error && (
        <p id={`${id}-note`} className="error">
          {error}
        </p>
      )}
    </div>
  )
}

import { useEffect, useRef, useState } from 'react'
import { Icon } from './Icon.tsx'
import { Popup } from './Popup.tsx'

interface Props {
  cards: { id: string; label: string }[]
  /** Ids of cards that are not shown. */
  hidden: string[]
  onChange: (hidden: string[]) => void
}

/** One button that opens a checkbox for every card. */
export function CardFilter({ cards, hidden, onChange }: Props) {
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const [isOpen, setIsOpen] = useState(false)
  const shownCount = cards.filter((c) => !hidden.includes(c.id)).length
  const isFiltered = shownCount < cards.length

  useEffect(() => {
    if (!isOpen) return
    const onPointerDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setIsOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [isOpen])

  return (
    <div
      ref={root}
      onKeyDown={(event) => {
        if (!isOpen || event.key !== 'Escape') return
        setIsOpen(false)
        button.current?.focus()
      }}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setIsOpen(false)
      }}
    >
      <button
        ref={button}
        type="button"
        className={isFiltered ? 'text-button filtered' : 'text-button'}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
      >
        <Icon name="filter" />
        {isFiltered ? `เลือกบัตร ${shownCount}/${cards.length}` : 'เลือกบัตร'}
      </button>
      {isOpen && (
        <Popup anchor={button} role="dialog" aria-label="เลือกบัตรที่ต้องการเห็น" tabIndex={-1}>
          <label className="check-option">
            <input
              type="checkbox"
              ref={(input) => {
                if (input) input.indeterminate = isFiltered && shownCount > 0
              }}
              checked={!isFiltered}
              onChange={() => onChange(isFiltered ? [] : cards.map((c) => c.id))}
            />
            ทุกบัตร
          </label>
          {cards.map(({ id, label }) => (
            <label key={id} className="check-option">
              <input
                type="checkbox"
                checked={!hidden.includes(id)}
                onChange={() => onChange(hidden.includes(id) ? hidden.filter((other) => other !== id) : [...hidden, id])}
              />
              {label}
            </label>
          ))}
        </Popup>
      )}
    </div>
  )
}

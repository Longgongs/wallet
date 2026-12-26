import { useEffect, useRef } from 'react'
import type { MouseEvent, ReactNode, RefObject } from 'react'

interface Props {
  ref: RefObject<HTMLDialogElement | null>
  titleId: string
  className?: string
  children: ReactNode
  onClosed: () => void
}

/** Opens at once. Closes on Escape, or on a press outside it. */
export function Dialog({ ref, titleId, className, children, onClosed }: Props) {
  const pressedOutside = useRef(false)

  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal()
  }, [ref])

  // The backdrop belongs to the dialog element, and so does its padding: tell them apart by position.
  function isOutside(event: MouseEvent<HTMLDialogElement>) {
    if (event.target !== event.currentTarget) return false
    const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect()
    return event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom
  }

  return (
    <dialog
      ref={ref}
      className={className}
      aria-labelledby={titleId}
      onClose={onClosed}
      // Both ends must be outside, or selecting text past the edge would close it.
      onPointerDown={(event) => {
        pressedOutside.current = isOutside(event)
      }}
      onClick={(event) => {
        if (pressedOutside.current && isOutside(event)) event.currentTarget.close()
      }}
    >
      {children}
    </dialog>
  )
}

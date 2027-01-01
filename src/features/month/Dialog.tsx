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

  // The on-screen keyboard of a phone covers the page without resizing it, so say how much is left.
  useEffect(() => {
    const view = window.visualViewport
    if (!view) return
    const update = () => {
      const style = ref.current?.style
      // A page that is zoomed in is smaller for another reason.
      const covered = view.scale > 1.01 ? 0 : Math.max(0, window.innerHeight - view.height - view.offsetTop)
      style?.setProperty('--covered', `${covered}px`)
      style?.setProperty('--visible', covered > 0 ? `${view.height}px` : '100dvh')
    }
    update()
    view.addEventListener('resize', update)
    view.addEventListener('scroll', update)
    return () => {
      view.removeEventListener('resize', update)
      view.removeEventListener('scroll', update)
    }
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
      // React also reports the closing of a dialog inside this one.
      onClose={(event) => {
        if (event.target === event.currentTarget) onClosed()
      }}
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

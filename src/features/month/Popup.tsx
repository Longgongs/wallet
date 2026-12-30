import { useEffect, useLayoutEffect, useRef } from 'react'
import type { ComponentProps, RefObject } from 'react'

const GAP = 4
const MAX_HEIGHT = 352

interface Props extends ComponentProps<'div'> {
  anchor: RefObject<HTMLElement | null>
}

/**
 * A panel beside a form control, open for as long as it is rendered. It is in the top layer,
 * so a dialog neither clips it nor grows with it.
 */
export function Popup({ anchor, children, ...props }: Props) {
  const popup = useRef<HTMLDivElement>(null)

  // After every render, because the contents change its height.
  useLayoutEffect(() => {
    if (!popup.current || !anchor.current) return
    if (!popup.current.matches(':popover-open')) popup.current.showPopover()
    place(popup.current, anchor.current)
  })

  useEffect(() => {
    const update = () => popup.current && anchor.current && place(popup.current, anchor.current)
    window.addEventListener('scroll', update, true)
    window.addEventListener('resize', update)
    // The on-screen keyboard of a phone changes only this one.
    window.visualViewport?.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', update, true)
      window.removeEventListener('resize', update)
      window.visualViewport?.removeEventListener('resize', update)
    }
  }, [anchor])

  return (
    <div {...props} ref={popup} popover="manual" className={`popup ${props.className ?? ''}`}>
      {children}
    </div>
  )
}

/** Below the control, or above it when there is more room. */
function place(popup: HTMLElement, anchor: HTMLElement) {
  const box = anchor.getBoundingClientRect()
  popup.style.minWidth = `${box.width}px`

  const view = window.visualViewport
  const viewTop = view?.offsetTop ?? 0
  const viewBottom = viewTop + (view?.height ?? window.innerHeight)
  const below = viewBottom - box.bottom - 2 * GAP
  const above = box.top - viewTop - 2 * GAP
  const wanted = Math.min(MAX_HEIGHT, popup.scrollHeight + popup.offsetHeight - popup.clientHeight)
  const isAbove = wanted > below && above > below
  const height = Math.max(0, Math.min(wanted, isAbove ? above : below))

  popup.style.maxHeight = `${height}px`
  popup.style.top = `${isAbove ? box.top - GAP - height : box.bottom + GAP}px`
  popup.style.left = `${Math.max(GAP, Math.min(box.left, document.documentElement.clientWidth - popup.offsetWidth - GAP))}px`
}

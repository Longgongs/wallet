// Which screen is open lives in the address, so the back button works.
// Hash routing, because GitHub Pages has no fallback for other paths.
import { useSyncExternalStore } from 'react'

const SCREENS = ['overview', 'entries', 'cards', 'savings', 'settings'] as const
export type Screen = (typeof SCREENS)[number]

export const screenHref = (screen: Screen) => `#/${screen}`

export const screenFromHash = (hash: string): Screen => SCREENS.find((s) => screenHref(s) === hash) ?? 'overview'

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

export const useScreen = (): Screen => useSyncExternalStore(subscribe, () => screenFromHash(window.location.hash))

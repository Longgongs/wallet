import { useSyncExternalStore } from 'react'

/** Matches the width at which styles.css switches to the layout for wide screens. */
const query = window.matchMedia('(min-width: 52rem)')

function subscribe(onChange: () => void) {
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

export const useIsWide = (): boolean => useSyncExternalStore(subscribe, () => query.matches)
